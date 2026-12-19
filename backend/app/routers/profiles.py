"""
Profiles: picture, name and the basics asked at sign-up — a student's year of study, a teacher's title (+ a short
bio). Nothing else is kept (data minimisation).

Who sees what
  - teachers' and admins' profiles: everyone who is signed in (with the subjects they teach)
  - a student's profile: the student, teachers and admins
  - e-mail: the person, admins; others only when the person chose "show my e-mail"

Routes
  GET/PUT /profile                 my profile
  PUT/DELETE /profile/avatar       my picture (a square JPEG/PNG/WebP, max 512 KB — the browser resizes it first)
  POST /profile/password           change my password (password accounts)
  GET /users/{id}/profile          someone's profile, as I may see it
  GET /users/{id}/avatar?v=&s=     the picture (signed link, so <img> works without the login token)
"""
import uuid
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user
from app.core import passwords
from app.core.security import avatar_signature, avatar_url, create_access_token, hash_password, verify_password
from app.database import get_db
from app.core import accounts, recovery
from app.schemas.user import RecoverySetIn
from app.services import observability
from app.models.task import Subject, SubjectTeacher
from app.models.user import User, UserProfile

router = APIRouter(tags=["profiles"])

MAX_AVATAR = 512 * 1024
_MAGIC = {b"\xff\xd8\xff": "image/jpeg", b"\x89PNG\r\n\x1a\n": "image/png"}


class ProfileIn(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    title: str = Field("", max_length=120)
    bio: str = Field("", max_length=3000)
    study_year: Optional[int] = Field(None, ge=1, le=6)
    show_email: bool = True


class PasswordIn(BaseModel):
    current: str = Field(min_length=1, max_length=200)
    new: str = Field(min_length=8, max_length=200)


async def _profile(db: AsyncSession, user_id) -> UserProfile | None:
    return (await db.execute(select(UserProfile).where(UserProfile.user_id == user_id))).scalar_one_or_none()


def _staff(u: User) -> bool:
    return u.role != "student"


async def _teaches(db: AsyncSession, u: User) -> list[dict]:
    rows = (await db.execute(select(Subject).join(SubjectTeacher, SubjectTeacher.subject_id == Subject.id)
                             .where(SubjectTeacher.user_id == u.id).order_by(Subject.name))).scalars().all()
    return [{"id": str(x.id), "name": x.name, "code": x.finki_code or x.code} for x in rows]


def _out(u: User, p: UserProfile | None, *, email: bool) -> dict:
    p = p or UserProfile()
    out = {
        "id": str(u.id), "name": u.name, "role": u.role, "avatar_url": avatar_url(u.id, u.avatar_version),
        "email": u.email if email else None, "bio": p.bio or "",
    }
    if _staff(u):
        out["title"] = p.title or ""
    else:
        out["study_year"] = p.study_year
    return out


@router.get("/profile")
async def my_profile(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    p = await _profile(db, user.id)
    out = _out(user, p, email=True)
    out.update({"show_email": p.show_email if p else True, "auth_provider": user.auth_provider, "email": user.email,
                "study_year": p.study_year if p else None, "title": p.title if p else "",
                "profile_complete": await accounts.profile_complete(db, user),
                "recovery_question": user.recovery_question if user.recovery_answer_hash else ""})
    if user.role == "teacher":
        out["subjects"] = await _teaches(db, user)
    return out


@router.put("/profile")
async def update_profile(body: ProfileIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    p = await _profile(db, user.id)
    if p is None:
        p = UserProfile(user_id=user.id)
        db.add(p)
    user.name = body.name.strip()
    p.bio, p.show_email = body.bio.strip(), body.show_email
    if _staff(user):
        p.title = body.title.strip()
    else:
        p.study_year = body.study_year
    await db.commit()
    return await my_profile(db, user)


@router.put("/profile/avatar")
async def upload_avatar(file: UploadFile = File(...), db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    data = await file.read(MAX_AVATAR + 1)
    if len(data) > MAX_AVATAR:
        raise HTTPException(status_code=413, detail="Picture too large")
    kind = next((t for m, t in _MAGIC.items() if data.startswith(m)), None)
    if kind is None and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        kind = "image/webp"
    if kind is None:  # checked by content, not by the name or the type the browser claims
        raise HTTPException(status_code=422, detail="Use a JPEG, PNG or WebP picture")
    p = await _profile(db, user.id)
    if p is None:
        p = UserProfile(user_id=user.id)
        db.add(p)
    p.avatar, p.avatar_type = data, kind
    user.avatar_version = (user.avatar_version or 0) + 1
    await db.commit()
    return {"avatar_url": avatar_url(user.id, user.avatar_version)}


@router.delete("/profile/avatar", status_code=204)
async def delete_avatar(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    p = await _profile(db, user.id)
    if p is not None:
        p.avatar, p.avatar_type = None, ""
    user.avatar_version = None
    await db.commit()


@router.post("/profile/password")
async def change_password(body: PasswordIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    if user.auth_provider != "password":
        raise HTTPException(status_code=400, detail="Use Microsoft sign-in")
    if not await run_in_threadpool(verify_password, body.current, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is wrong")
    # students and teachers: a strong one (the admin's password comes from .env and isn't checked)
    if user.role != "admin" and passwords.problems(body.new, user.email, user.name):
        raise HTTPException(status_code=422, detail="auth.weakPassword")
    user.password_hash = await run_in_threadpool(hash_password, body.new)
    user.tokens_valid_after = datetime.utcnow()   # signed out everywhere else; this browser gets a new token
    await db.commit()
    return {"access_token": create_access_token({"sub": str(user.id)})}


@router.get("/users/{user_id}/profile")
async def user_profile(user_id: uuid.UUID, db: AsyncSession = Depends(get_db), viewer: User = Depends(get_current_user)):
    target = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    me, admin = viewer.id == target.id, viewer.role == "admin"
    if not (_staff(target) or _staff(viewer) or me):
        raise HTTPException(status_code=404, detail="User not found")
    p = await _profile(db, target.id)
    out = _out(target, p, email=me or admin or (p.show_email if p else True))
    if target.role == "teacher":
        out["subjects"] = await _teaches(db, target)
    return out


@router.get("/users/{user_id}/avatar")
async def avatar(user_id: uuid.UUID, v: int = Query(...), s: str = Query(...), db: AsyncSession = Depends(get_db)):
    import hmac
    if not hmac.compare_digest(s, avatar_signature(user_id, v)):
        raise HTTPException(status_code=404, detail="Not found")
    row = (await db.execute(select(UserProfile.avatar, UserProfile.avatar_type, User.avatar_version)
                            .join(User, User.id == UserProfile.user_id).where(UserProfile.user_id == user_id))).first()
    if row is None or row[0] is None or row[2] != v:
        raise HTTPException(status_code=404, detail="Not found")
    # the version is in the link, so a new picture gets a new link: cache this one for a long time
    return Response(content=row[0], media_type=row[1], headers={
        "Cache-Control": "private, max-age=604800, immutable", "X-Content-Type-Options": "nosniff"})


@router.put("/profile/recovery", status_code=204)
async def set_recovery(body: RecoverySetIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """Set (or change) the secret word for a forgotten password. Changing an existing one asks for the password."""
    if user.auth_provider != "password":
        raise HTTPException(status_code=400, detail="Use Microsoft sign-in")
    if user.recovery_answer_hash and not await run_in_threadpool(verify_password, body.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is wrong")
    if not recovery.valid(body.question, body.answer):
        raise HTTPException(status_code=422, detail="auth.recoveryNeeded")
    user.recovery_question = body.question
    user.recovery_answer_hash = await run_in_threadpool(hash_password, recovery.normalize(body.answer))
    await db.commit()
    await observability.activity("recovery_set")
