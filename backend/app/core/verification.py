"""
Who someone is on the platform and how that is confirmed (asked at sign-up, see routers/auth.py).

  affiliation  role                      category           proof
  finki        student                   finki_student      a @students.finki.ukim.mk account | a photo of the index
  finki        professor/assistant/lab   finki_staff        a @finki.ukim.mk account | a staff document
  other        student                   external_student   a photo of the index of their faculty
  other        academy                   learner            a document of the academy / course
  self         learner                   learner            the "not a robot" check

The platform sends no e-mail: an account with a faculty e-mail counts as FINKI (and Microsoft sign-in proves it), the
others prove it with a document that the AI reads and compares with what was typed; the admin decides. Until then the
account is a plain student account: practising works, a teacher's rights or FocusLab don't.
"""
import re
from datetime import date

from app.config import settings

STAFF_POSITIONS = ("professor", "assistant", "lab")
DOC_KIND = {("finki", "student"): "finki_index", ("finki", "staff"): "staff_doc",
            ("other", "student"): "other_index", ("other", "academy"): "academy_doc"}


def _domains(v: str) -> set[str]:
    return {d.strip().lower().lstrip("@") for d in (v or "").split(",") if d.strip()}


def domain(email: str) -> str:
    return (email or "").strip().lower().rpartition("@")[2]


def faculty_kind(email: str) -> str | None:
    """"student" / "staff" for a faculty e-mail, else None."""
    d = domain(email)
    if d in _domains(settings.STUDENT_EMAIL_DOMAINS):
        return "student"
    if d in _domains(settings.TEACHER_EMAIL_DOMAINS):
        return "staff"
    return None


def personal(email: str) -> bool:
    return domain(email) in _domains(settings.PERSONAL_EMAIL_DOMAINS)


def allowed(email: str) -> bool:
    return faculty_kind(email) is not None or personal(email)


def category_for(affiliation: str, role: str) -> str:
    if affiliation == "finki":
        return "finki_student" if role == "student" else "finki_staff"
    if affiliation == "other" and role == "student":
        return "external_student"
    return "learner"


# ---------------------------------------------------------------------------
# ЕМБГ (the Macedonian personal number): only compared with the document, never stored
# ---------------------------------------------------------------------------

def embg_valid(embg: str) -> bool:
    d = [int(c) for c in embg] if re.fullmatch(r"\d{13}", embg or "") else None
    if not d:
        return False
    s = sum(w * (d[i] + d[i + 6]) for i, w in enumerate((7, 6, 5, 4, 3, 2)))
    k = 11 - s % 11
    k = 0 if k == 11 else k
    return k != 10 and k == d[12] and embg_birthdate(embg) is not None


def embg_birthdate(embg: str) -> date | None:
    try:
        dd, mm, yyy = int(embg[0:2]), int(embg[2:4]), int(embg[4:7])
        return date(yyy + (1000 if yyy >= 800 else 2000), mm, dd)
    except (ValueError, IndexError):
        return None
