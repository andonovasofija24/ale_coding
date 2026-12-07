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


def _complete(user, p) -> bool:
    if user.role == "admin":
        return True
    if not (user.name or "").strip() or not user.avatar_version or p is None:
        return False
    return bool(p.study_year) if user.role == "student" else bool((p.title or "").strip())


async def profile_complete(db, user) -> bool:
    """The basics every account gives at sign-up: a name, a picture, and a student's year of study or a teacher's
    title. (The admin is never asked.)"""
    return _complete(user, await _basics(db, user))


async def user_out(db, user):
    """The signed-in user, with whether the basics are there and the year of study / title (shown on the home card)."""
    from app.schemas.user import UserOut
    p = await _basics(db, user)
    return UserOut.model_validate(user).model_copy(update={
        "profile_complete": _complete(user, p),
        "study_year": p.study_year if p and user.role == "student" else None,
        "title": (p.title or "") if p and user.role != "student" else "",
    })
