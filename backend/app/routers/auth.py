"""
Sign-up, sign-in and the documents that confirm an account (rules: core/verification.py).

  POST /auth/register                 the account (multipart: "data" = JSON, optional "document" = a picture / PDF)
  POST /auth/login                    e-mail + password
  GET  /auth/me                       the signed-in account
  GET  /auth/config                   what the sign-up form needs (Turnstile key, e-mail domains, programmes)
  GET  /auth/subjects                 the subjects a FINKI student chooses from
  POST /auth/verification/document    a (new) document for the admin to check
  POST /auth/email/verify             the link from the confirmation e-mail (confirms the address, signs in)
  POST /auth/email/resend             a new confirmation e-mail
  POST /auth/password/forgot          a forgotten password: a link by e-mail
  POST /auth/password/reset           that link + a new password (every other session is signed out)
  POST /auth/recovery/question        a forgotten password, the other way: which kind of secret word this e-mail chose
  POST /auth/recovery/reset           the secret word + a new password (every other session is signed out)

E-mail (services/mailer.py) is sent only when SMTP is configured: then a new account confirms its address with a link
before using the platform, and a forgotten password can be reset by a link too. The secret word always works.
"""
import json
from datetime import date, datetime

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.core import accounts, codes, passwords, recovery, throttle
from app.core import verification as vf
from app.core.deps import get_current_user
from app.core.security import create_access_token, hash_password, verify_password
from app.database import AsyncSessionLocal, get_db
from app.models.focus import StudentSubject
from app.models.task import Subject, SubjectTeacher
from app.models.user import User, UserProfile, VerificationRequest
from app.schemas.user import (EmailTokenIn, ForgotIn, IndexData, RecoveryQuestionIn, RecoveryResetIn, ResetLinkIn,
                              TokenResponse, UserLogin, UserOut, UserRegister)
from app.services import captcha, document_check, mailer, observability

router = APIRouter(prefix="/auth", tags=["auth"])

POSITION_TITLE = {"professor": "Професор", "assistant": "Асистент", "lab": "Лаборант"}


def _mask(email: str) -> str:
    """An unknown e-mail in the logs, without giving it away: a***@finki.ukim.mk."""
    name, _, domain = (email or "").partition("@")
    return (name[:1] + "***@" + domain) if domain else "***"


def _ip(request: Request) -> str:
    if settings.TRUST_PROXY_HEADERS and request.headers.get("x-forwarded-for"):
        return request.headers["x-forwarded-for"].split(",")[0].strip()
    return request.client.host if request.client else ""


def _wait(key: str, limit: int, window: int) -> None:
    wait = throttle.allow(key, limit, window)
    if wait:
        raise HTTPException(status_code=429, detail="auth.tooMany", headers={"Retry-After": str(wait)})


async def _token_response(db, user: User) -> TokenResponse:
    return TokenResponse(access_token=create_access_token({"sub": str(user.id)}), user=await accounts.user_out(db, user))


# ---------------------------------------------------------------------------
# what follows a confirmation
# ---------------------------------------------------------------------------

def _settle(user: User) -> None:
    """After an admin's approval: a confirmed FINKI staff member becomes a teacher."""
    if user.verification == "verified" and user.category == "finki_staff" and user.role == "student":
        user.role = "teacher"


async def _run_document_check(request_id, kind: str, claimed: dict, image: bytes, media_type: str) -> None:
    """In the background, after the answer to the sign-up: the AI reads the document (a few seconds)."""
    result = await document_check.check(kind, claimed, image, media_type)
    async with AsyncSessionLocal() as db:
        vr = await db.get(VerificationRequest, request_id)
        if vr is None or vr.status != "pending":
            return
        vr.ai_check = result
        if settings.AUTO_APPROVE_DOCUMENTS and result.get("recommendation") == "approve":
            user = await db.get(User, vr.user_id)
            from app.routers.verifications import apply_decision
            await apply_decision(db, vr, user, approve=True, reason="", admin=None)
        await db.commit()


def _claimed(kind: str, name: str, institution: str, position: str, index: IndexData | None) -> dict:
    """What the person typed that the document has to show; checked for completeness here."""
    d = index or IndexData()
    if kind in ("finki_index", "other_index"):
        need = {"index_no": d.index_no, "embg": d.embg, "parent_name": d.parent_name, "birth_date": d.birth_date,
                "program": d.program, "enrolled": d.enrolled}
        if any(not str(v).strip() for v in need.values()):
            raise HTTPException(status_code=422, detail="auth.indexDataNeeded")
        embg = "".join(ch for ch in d.embg if ch.isdigit())
        if not vf.embg_valid(embg):
            raise HTTPException(status_code=422, detail="auth.embgInvalid")
        try:
            born = date.fromisoformat(d.birth_date)
        except ValueError:
            raise HTTPException(status_code=422, detail="auth.indexDataNeeded")
        if vf.embg_birthdate(embg) != born:
            raise HTTPException(status_code=422, detail="auth.embgBirthdate")
        out = {"name": name, "index_no": d.index_no.strip(), "embg": embg, "parent_name": d.parent_name.strip(),
               "birth_date": d.birth_date, "birth_place": d.birth_place.strip(), "citizenship": d.citizenship.strip(),
               "program": d.program.strip(), "enrolled": d.enrolled}
        if kind == "other_index":
            out["institution"] = institution
        return out
    if kind == "staff_doc":
        return {"name": name, "position": POSITION_TITLE.get(position, position)}
    return {"name": name, "institution": institution, "course": d.course.strip()}


async def _store_document(db, background: BackgroundTasks, user: User, kind: str, claimed: dict,
                          document: UploadFile) -> None:
    data = await document.read(document_check.MAX_BYTES + 1)
    try:
        image, media_type = await run_in_threadpool(document_check.prepare, data, document.content_type or "")
    except ValueError:
        raise HTTPException(status_code=422, detail="auth.documentUnreadable")
    # older requests that wait are replaced (and their pictures dropped)
    for old in (await db.execute(select(VerificationRequest).where(VerificationRequest.user_id == user.id,
                                                                   VerificationRequest.status == "pending"))).scalars():
        old.status, old.document, old.reason, old.decided_at = "replaced", None, "", datetime.utcnow()
    vr = VerificationRequest(user_id=user.id, kind=kind, claimed=document_check.public_claimed(claimed),
                             document=image, document_type=media_type, ai_check={"status": "checking"})
    db.add(vr)
    await db.flush()
    user.verification = "pending"
    background.add_task(_run_document_check, vr.id, kind, claimed, image, media_type)


# ---------------------------------------------------------------------------
# sign-up and sign-in
# ---------------------------------------------------------------------------

@router.get("/config")
async def signup_config():
    return {"turnstile_site_key": settings.TURNSTILE_SITE_KEY if captcha.enabled() else "",

            "mail_enabled": mailer.enabled(),   # confirmation e-mails, and a forgotten password by link
            "personal_domains": sorted(vf._domains(settings.PERSONAL_EMAIL_DOMAINS)),
            "student_domains": sorted(vf._domains(settings.STUDENT_EMAIL_DOMAINS)),
            "staff_domains": sorted(vf._domains(settings.TEACHER_EMAIL_DOMAINS)),
            "programmes": [{"code": k, "name": v} for k, v in document_check.FINKI_PROGRAMMES.items()]}


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(request: Request, background: BackgroundTasks, data: str = Form(...),
                   document: UploadFile | None = File(None), db: AsyncSession = Depends(get_db)):
    try:
        body = UserRegister.model_validate(json.loads(data))
    except (ValueError, ValidationError):
        raise HTTPException(status_code=422, detail="auth.formInvalid")
    _wait("register:" + _ip(request), 10, 3600)
    if not await captcha.human(body.captcha, _ip(request)):
        raise HTTPException(status_code=400, detail="auth.captcha")
    email = body.email.strip().lower()
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="auth.nameRequired")
    if not vf.allowed(email):
        await observability.activity("register", ok=False, email=_mask(email), reason="domain")
        raise HTTPException(status_code=403, detail="auth.emailDomain")
    if (await db.execute(select(User.id).where(func.lower(User.email) == email))).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    if passwords.problems(body.password, email, name):
        raise HTTPException(status_code=422, detail="auth.weakPassword")
    if not recovery.valid(body.recovery_question, body.recovery_answer):
        raise HTTPException(status_code=422, detail="auth.recoveryNeeded")

    aff, role = body.affiliation, body.role
    staff = role in vf.STAFF_POSITIONS
    valid_roles = {"finki": ("student", *vf.STAFF_POSITIONS), "other": ("student", "academy"), "self": ("learner",)}
    if role not in valid_roles[aff]:
        raise HTTPException(status_code=422, detail="auth.formInvalid")
    category = vf.category_for(aff, role)
    institution = body.institution.strip()
    if aff == "other" and not institution:
        raise HTTPException(status_code=422, detail="auth.institutionNeeded")
    fk = vf.faculty_kind(email)
    want = "staff" if staff else "student"
    doc_kind = None
    if aff == "finki":
        if fk is not None and fk != want:
            raise HTTPException(status_code=422, detail="auth.emailRoleMismatch")
        if fk is None:   # Gmail / Yahoo: a document proves FINKI membership
            if document is None:
                raise HTTPException(status_code=422, detail="auth.proofNeeded")
            doc_kind = vf.DOC_KIND[("finki", "staff" if staff else "student")]
    else:
        if fk is not None:
            raise HTTPException(status_code=422, detail="auth.emailRoleMismatch")
        if aff == "other":
            if document is None:
                raise HTTPException(status_code=422, detail="auth.proofNeeded")
            doc_kind = vf.DOC_KIND[("other", role)]
    claimed = _claimed(doc_kind, name, institution, role, body.index) if doc_kind else None

    subject_ids = []
    if category == "finki_student" and not body.study_year:
        raise HTTPException(status_code=422, detail="reg.needYear")
    if True:
        # everyone chooses subjects at sign-up: FINKI staff the ones they teach; everyone else (FINKI students, students
        # of other faculties, academies, people learning on their own) the ones they want to practise
        subject_ids = list((await db.execute(select(Subject.id).where(Subject.id.in_(set(body.subject_ids)))))
                           .scalars()) if body.subject_ids else []
        if not subject_ids:
            raise HTTPException(status_code=422, detail="auth.subjectsNeeded")

    # A faculty e-mail is FINKI membership (staff: a teacher at once); learning on one's own needs no proof;
    # everyone else waits for the admin to look at their document.
    verified = fk is not None or aff == "self"
    user = User(email=email, password_hash=await run_in_threadpool(hash_password, body.password), name=name,
                role="teacher" if (fk == "staff" and staff) else "student", category=category,
                staff_position=role if staff else "", institution=institution if aff == "other" else "",
                verification="verified" if verified else "unverified",
                recovery_question=body.recovery_question,
                recovery_answer_hash=await run_in_threadpool(hash_password, recovery.normalize(body.recovery_answer)))
    db.add(user)
    await db.flush()
    db.add(UserProfile(user_id=user.id, study_year=body.study_year if category == "finki_student" else None,
                       title=(body.title.strip() or POSITION_TITLE.get(role, "")) if staff else ""))
    user.email_verified = not mailer.enabled()    # without e-mail there is nothing to wait for
    for sid in subject_ids:
        # staff: their subjects are kept from the start; teacher's rights in them come once the account is
        # confirmed (at once with a faculty e-mail, after the admin's approval with a document)
        db.add(SubjectTeacher(user_id=user.id, subject_id=sid) if staff else StudentSubject(user_id=user.id, subject_id=sid))
    if doc_kind:
        await _store_document(db, background, user, doc_kind, claimed, document)
    await db.commit()
    await db.refresh(user)
    observability.set_context(user_id=user.id)
    mail_ok = await _send_verify_email(db, user) if not user.email_verified else True
    await db.commit()
    await observability.activity("register", account=category, proof="document" if doc_kind else
                                 ("faculty_email" if fk else "none"), mail_sent=mail_ok)
    out = await _token_response(db, user)
    out.mail_failed = not mail_ok
    return out


@router.post("/login", response_model=TokenResponse)
async def login(data: UserLogin, request: Request, db: AsyncSession = Depends(get_db)):
    email = data.email.strip().lower()
    _wait("login:" + email, 10, 900)
    user = (await db.execute(select(User).where(func.lower(User.email) == email))).scalar_one_or_none()
    if user and user.auth_provider != "password":
        raise HTTPException(status_code=401, detail="Use Microsoft sign-in")
    if not user or not await run_in_threadpool(verify_password, data.password, user.password_hash):
        if user:
            observability.set_context(user_id=user.id)
        await observability.activity("login", ok=False, error="Invalid credentials",
                                     email=None if user else _mask(email))
        raise HTTPException(status_code=401, detail="Invalid credentials")
    observability.set_context(user_id=user.id)
    await observability.activity("login", method="password")
    return await _token_response(db, user)


@router.get("/me", response_model=UserOut)
async def me(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await accounts.user_out(db, current_user)


@router.get("/subjects")
async def subjects_for_signup(db: AsyncSession = Depends(get_db)):
    """The catalogue, with only what the sign-up form shows: a student chooses the subjects they take part in."""
    rows = (await db.execute(select(Subject).order_by(Subject.semester.is_(None), Subject.semester, Subject.position,
                                                      Subject.name))).scalars().all()
    return {"subjects": [{"id": str(s.id), "code": s.code, "name": s.name, "name_en": s.name_en, "semester": s.semester,
                          "elective": bool(s.elective), "icon": s.icon, "color": s.color} for s in rows]}


# ---------------------------------------------------------------------------
# a document after signing up
# ---------------------------------------------------------------------------

@router.post("/verification/document", response_model=UserOut)
async def upload_document(background: BackgroundTasks, data: str = Form("{}"), document: UploadFile = File(...),
                          db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """A (new) document after signing up — e.g. after the first one was rejected."""
    if user.verification == "verified" or (user.category == "learner" and not user.institution):
        raise HTTPException(status_code=409, detail="auth.alreadyVerified")
    _wait(f"document:{user.id}", 5, 3600)
    try:
        index = IndexData.model_validate(json.loads(data or "{}"))
    except (ValueError, ValidationError):
        raise HTTPException(status_code=422, detail="auth.formInvalid")
    if user.category == "finki_student":
        kind = "finki_index"
    elif user.category == "finki_staff":
        kind = "staff_doc"
    elif user.category == "external_student":
        kind = "other_index"
    else:
        kind = "academy_doc"
    claimed = _claimed(kind, user.name, user.institution, user.staff_position, index)
    await _store_document(db, background, user, kind, claimed, document)
    await db.commit()
    await observability.activity("verification_document", kind=kind)
    return await accounts.user_out(db, user)


# ---------------------------------------------------------------------------
# the e-mail: confirming the address, a forgotten password by link
# ---------------------------------------------------------------------------

async def _send_verify_email(db, user: User) -> bool:
    token = await codes.issue(db, user.id, "verify_email", user.email)
    return await mailer.send(user.email, "Потврдете ја е-поштата за ALE", [
        f"Здраво {user.name},",
        "Ви благодариме што се регистриравте на ALE, платформата за вежбање програмирање на ФИНКИ. "
        "Потврдете дека оваа адреса е ваша со копчето подолу. Врската важи 48 часа.",
        "Ако не сте се регистрирале вие, само игнорирајте ја пораката: без потврда сметката не може да се користи.",
    ], ("Потврди ја е-поштата", await mailer.link(f"/verify-email?token={token}")))


@router.post("/email/verify")
async def verify_email(body: EmailTokenIn, db: AsyncSession = Depends(get_db)):
    """The link from the confirmation e-mail: the address is confirmed and the person is signed in (on any device)."""
    row = await codes.use_link(db, "verify_email", body.token)
    user = await db.get(User, row.user_id) if row is not None else None
    if user is None or row.target.lower() != user.email.lower():
        await db.rollback()
        raise HTTPException(status_code=400, detail="auth.linkInvalid")
    user.email_verified = True
    await db.commit()
    observability.set_context(user_id=user.id)
    await observability.activity("email_verified")
    return await _token_response(db, user)


@router.post("/email/resend", status_code=204)
async def resend_email(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    if user.email_verified:
        return
    _wait(f"resend:{user.id}", 3, 900)
    ok = await _send_verify_email(db, user)
    await db.commit()
    if not ok:   # the mail server refused or could not be reached (the log says why)
        raise HTTPException(status_code=502, detail="auth.mailFailed")


@router.post("/password/forgot")
async def forgot_password(body: ForgotIn, request: Request, db: AsyncSession = Depends(get_db)):
    """A link for a new password, by e-mail. The answer is the same whether or not the account exists, so this
    can't be used to find out who is registered."""
    if not mailer.enabled():
        raise HTTPException(status_code=409, detail="auth.mailOff")
    email = body.email.strip().lower()
    _wait("forgot-ip:" + _ip(request), 20, 3600)
    if throttle.allow(f"forgot:{email}", 3, 900):
        return {"sent": True}   # silently: no flood, and no hint
    user = (await db.execute(select(User).where(func.lower(User.email) == email))).scalar_one_or_none()
    if user is not None and user.auth_provider == "password":
        token = await codes.issue(db, user.id, "reset_link", user.email)
        await db.commit()
        await mailer.send(user.email, "Нова лозинка за ALE", [
            f"Здраво {user.name},",
            "Некој (најверојатно вие) побара нова лозинка за вашата сметка на ALE. Поставете ја со копчето "
            "подолу. Врската важи 30 минути и може да се искористи само еднаш.",
            "Ако не сте побарале вие, игнорирајте ја пораката: лозинката останува иста.",
        ], ("Постави нова лозинка", await mailer.link(f"/reset-password?token={token}")))
        observability.set_context(user_id=user.id)
        await observability.activity("password_reset_requested")
    return {"sent": True}


@router.post("/password/reset", response_model=TokenResponse)
async def reset_with_link(body: ResetLinkIn, db: AsyncSession = Depends(get_db)):
    """The link from that e-mail + a new (strong) password: every other session is signed out, this one signs in."""
    row = await codes.use_link(db, "reset_link", body.token)
    user = await db.get(User, row.user_id) if row is not None else None
    if user is None:
        await db.rollback()
        raise HTTPException(status_code=400, detail="auth.linkInvalid")
    if user.role != "admin" and passwords.problems(body.new_password, user.email, user.name):
        await db.rollback()      # the link still works with a stronger password
        raise HTTPException(status_code=422, detail="auth.weakPassword")
    user.password_hash = await run_in_threadpool(hash_password, body.new_password)
    user.tokens_valid_after = datetime.utcnow()
    user.email_verified = True   # the link came to this inbox
    await db.commit()
    observability.set_context(user_id=user.id)
    await observability.activity("password_reset", ok=True)
    await mailer.send(user.email, "Лозинката за ALE е променета", [
        f"Здраво {user.name},",
        f"Лозинката за вашата сметка на ALE е променета ({datetime.now():%d.%m.%Y %H:%M}). Сите други најави се одјавени.",
        "Ако не сте ја промениле вие, веднаш побарајте нова лозинка и известете го администраторот.",
    ])
    return await _token_response(db, user)


# ---------------------------------------------------------------------------
# a forgotten password: the secret word (core/recovery.py)
# ---------------------------------------------------------------------------

async def _password_user(db: AsyncSession, email: str):
    u = (await db.execute(select(User).where(func.lower(User.email) == email))).scalar_one_or_none()
    return u if u and u.auth_provider == "password" and u.recovery_answer_hash else None


@router.post("/recovery/question")
async def recovery_question(data: RecoveryQuestionIn, db: AsyncSession = Depends(get_db)):
    """Which kind of word this e-mail chose. An unknown e-mail gets a question too (always the same), so the answer
    doesn't tell who has an account."""
    email = data.email.strip().lower()
    u = await _password_user(db, email)
    return {"question": u.recovery_question if u else recovery.decoy_question(email)}


@router.post("/recovery/reset", response_model=TokenResponse)
async def recovery_reset(data: RecoveryResetIn, db: AsyncSession = Depends(get_db)):
    """The right secret word: a new (strong) password is set, every other session is signed out, this one signs in."""
    email = data.email.strip().lower()
    wait = recovery.locked_for(email)
    if wait:
        raise HTTPException(status_code=429, detail="auth.recoveryLocked", headers={"Retry-After": str(wait)})
    u = await _password_user(db, email)
    ok = u is not None and await run_in_threadpool(verify_password, recovery.normalize(data.answer), u.recovery_answer_hash)
    if not ok:
        recovery.failed(email)
        if u:
            observability.set_context(user_id=u.id)
        await observability.activity("password_recovery", ok=False, email=None if u else _mask(email))
        raise HTTPException(status_code=400, detail="auth.recoveryWrong")
    if u.role != "admin" and passwords.problems(data.new_password, u.email, u.name):
        raise HTTPException(status_code=422, detail="auth.weakPassword")
    recovery.succeeded(email)
    u.password_hash = await run_in_threadpool(hash_password, data.new_password)
    u.tokens_valid_after = datetime.utcnow()
    await db.commit()
    observability.set_context(user_id=u.id)
    await observability.activity("password_recovery", ok=True)
    return await _token_response(db, u)
