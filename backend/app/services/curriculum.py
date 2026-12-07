"""
How far a subject has got with its material, for the AI tutor.

Each subject has a plan of 12 weeks (subject_weeks: what is taught each week), kept by its teachers, and the
semester's first day (subjects.start_date). From today's date the tutor knows which week it is — or the teachers'
"we are at week N" (subjects.week_override) when the class is ahead of or behind the calendar.

The tutor's FIRST solution of a task uses only what was taught up to now (e.g. no arrays before the week of arrays);
later material may be mentioned, but only as another solution ("you will learn … later; then it can also be …").
"""
from contextvars import ContextVar
from datetime import date
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.task import Subject, SubjectWeek, Task

WEEKS = 12

# the curriculum note of the task being worked on in this request ("" = no plan: the tutor uses anything)
_note: ContextVar[str] = ContextVar("ale_curriculum_note", default="")


def week_of(subject: Subject, today: Optional[date] = None) -> Optional[int]:
    """The current week of the plan (1–12; 13 = the semester is over), or None if unknown."""
    if subject.week_override:
        return max(1, min(WEEKS + 1, subject.week_override))
    if not subject.start_date:
        return None
    days = ((today or date.today()) - subject.start_date).days
    if days < 0:
        return 0                      # the semester hasn't started: nothing taught yet
    return min(WEEKS + 1, days // 7 + 1)


def _topics(w: SubjectWeek) -> str:
    items = [t.strip(" -•\t") for t in (w.topics or "").splitlines() if t.strip(" -•\t")]
    head = (w.title or "").strip()
    if head and items:
        return f"{head}: " + "; ".join(items)
    return head or "; ".join(items)


async def progress(db: AsyncSession, subject: Subject, today: Optional[date] = None) -> dict:
    """{"week", "covered": [(week, text)], "upcoming": [(week, text)], "planned": bool}"""
    weeks = (await db.execute(select(SubjectWeek).where(SubjectWeek.subject_id == subject.id)
                              .order_by(SubjectWeek.week))).scalars().all()
    now = week_of(subject, today)
    plan = [(w.week, _topics(w)) for w in weeks if _topics(w)]
    if now is None:
        return {"week": None, "covered": [], "upcoming": [], "planned": bool(plan)}
    return {"week": now, "covered": [x for x in plan if x[0] <= now], "upcoming": [x for x in plan if x[0] > now],
            "planned": bool(plan)}


def note(p: dict, subject_name: str) -> str:
    """The text the tutor's prompts get ("" if the subject has no plan or no date)."""
    if not p.get("planned") or p.get("week") is None:
        return ""
    week = p["week"]
    covered = "\n".join(f"- week {w}: {t}" for w, t in p["covered"]) or "- (nothing yet: the semester has just started)"
    upcoming = "\n".join(f"- week {w}: {t}" for w, t in p["upcoming"]) or "- (nothing: all the material was taught)"
    when = f"week {week} of {WEEKS}" if week <= WEEKS else "after the last week (everything was taught)"
    return f"""
COURSE PROGRESS — the subject "{subject_name}" is now at {when}.
Taught so far:
{covered}
Not taught yet:
{upcoming}
RULE: guide the FIRST solution only with what was taught so far — never require a concept, construct or library
from "Not taught yet" (e.g. if arrays are not taught yet, solve it without arrays) when the task can be solved
without it. Later material MAY be mentioned, but only as a second, alternative solution ("when you learn X, this
can also be done with …"). If the task truly cannot be solved without later material, say so briefly and introduce
only the minimum needed.
"""


async def note_for(db: AsyncSession, subject: Subject, week: Optional[int] = None) -> str:
    """The note for writing a task of `week` (material up to that week), or of the current week if None."""
    p = await progress(db, subject)
    if week is not None:
        everything = p["covered"] + p["upcoming"]
        p = {"week": week, "covered": [x for x in everything if x[0] <= week],
             "upcoming": [x for x in everything if x[0] > week], "planned": p["planned"]}
    return note(p, subject.name)


async def note_for_task(db: AsyncSession, task: Task, today: Optional[date] = None) -> str:
    if task.subject_id is None:
        return ""
    subject = await db.get(Subject, task.subject_id)
    if subject is None:
        return ""
    return note(await progress(db, subject, today), subject.name)


async def use_for_task(db: AsyncSession, task: Task) -> str:
    """Set the note for the AI calls of this request (and return it)."""
    n = await note_for_task(db, task)
    _note.set(n)
    return n


def use(text: str) -> None:
    _note.set(text or "")


def current_note() -> str:
    return _note.get()
