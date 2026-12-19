"""
The type of an account from its e-mail (no choosing, no asking):

  …@students.finki.ukim.mk   → student  (and, on their own, the spaces of their study plan)
  …@finki.ukim.mk            → teacher  (with no permissions anywhere until the admin adds them to a subject)
  anything else              → may not sign up (the admin can still make such an account by hand)

The domains come from STUDENT_EMAIL_DOMAINS / TEACHER_EMAIL_DOMAINS (comma-separated, exact domains). Admin accounts
are never changed by this.
"""
from typing import Optional

from app.config import settings


def _domains(v: str) -> set[str]:
    return {d.strip().lower().lstrip("@") for d in (v or "").split(",") if d.strip()}


def account_for_email(email: str) -> Optional[str]:
    """"student" / "teacher" / None (a domain we don't take)."""
    domain = (email or "").strip().lower().rpartition("@")[2]
    if not domain:
        return None
    if domain in _domains(settings.STUDENT_EMAIL_DOMAINS):
        return "student"
    if domain in _domains(settings.TEACHER_EMAIL_DOMAINS):
        return "teacher"
    return None


async def _basics(db, user):
    from sqlalchemy import select
    from app.models.user import UserProfile
    return (await db.execute(select(UserProfile).where(UserProfile.user_id == user.id))).scalar_one_or_none()


def _complete(user, p, chosen: bool = True) -> bool:
    if user.role == "admin":
        return True
    if not (user.name or "").strip() or not user.avatar_version or p is None:
        return False
    if user.auth_provider == "password" and not user.recovery_answer_hash:
        return False
    if user.category == "finki_student":
        return bool(p.study_year) and chosen
    if user.role == "teacher":
        return bool((p.title or "").strip()) and chosen
    return chosen


async def _chosen(db, user) -> bool:
    """FINKI staff chose the subjects they teach; every learner (FINKI or not) the subjects they practise."""
    from sqlalchemy import select
    if user.category == "finki_staff":
        from app.models.task import SubjectTeacher
        return (await db.execute(select(SubjectTeacher.subject_id).where(SubjectTeacher.user_id == user.id).limit(1))).first() is not None
    if user.role == "student":
        from app.models.focus import StudentSubject
        return (await db.execute(select(StudentSubject.subject_id).where(StudentSubject.user_id == user.id).limit(1))).first() is not None
    return True


async def profile_complete(db, user) -> bool:
    """The basics every account gives at sign-up: a name, a picture and (password accounts) a secret word; a FINKI
    student's year of study and subjects, a teacher's title. (The admin is never asked.)"""
    return _complete(user, await _basics(db, user), await _chosen(db, user))


async def user_out(db, user):
    """The signed-in user, with whether the basics are there, the year of study / title, and what is still to confirm."""
    from sqlalchemy import select
    from app.schemas.user import UserOut
    from app.models.user import VerificationRequest
    p = await _basics(db, user)
    chosen = await _chosen(db, user)
    last = (await db.execute(select(VerificationRequest.status, VerificationRequest.reason)
                             .where(VerificationRequest.user_id == user.id)
                             .order_by(VerificationRequest.created_at.desc()).limit(1))).first()
    return UserOut.model_validate(user).model_copy(update={
        "profile_complete": _complete(user, p, chosen),
        "study_year": p.study_year if p and user.role == "student" else None,
        "title": (p.title or "") if p and user.role != "student" else "",
        "subjects_chosen": chosen,
        "email_pending": not user.email_verified,
        "recovery_set": user.role == "admin" or user.auth_provider != "password" or bool(user.recovery_answer_hash),
        "verification_reason": last.reason if last and last.status == "rejected" else "",
        "document_pending": bool(last and last.status == "pending"),
    })
