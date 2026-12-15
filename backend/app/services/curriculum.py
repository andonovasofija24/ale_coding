"""
How far a subject has got with its material, for the AI tutor.

Each subject has a plan of 12 weeks (subject_weeks: what is taught each week), kept by its teachers. The semester has
two parts, one per колоквиум: weeks 1–6 (subjects.start_date … part1_end) and weeks 7–12 (part2_start … part2_end);
between them is the колоквиумска недела, which is not a week of the plan (its dates move from year to year, so each
part has its own dates). From today's date the tutor knows which week it is — or the teachers' "we are at week N"
(subjects.week_override) when the class is ahead of or behind the calendar.

A part that starts on a Wednesday, Thursday or Friday (or a weekend): those days and the whole next Monday–Friday
are its first week, and week 1's material is what was taught in both (some subjects do hold classes on those days).
When there were no classes on those first days, the teachers give the next Monday as the start instead.

The tutor's FIRST solution of a task uses only what was taught up to now (e.g. no arrays before the week of arrays);
later material may be mentioned, but only as another solution ("you will learn … later; then it can also be …").
"""
from contextvars import ContextVar
from datetime import date, timedelta
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.task import Subject, SubjectWeek, Task

WEEKS = 12

# the curriculum note of the task being worked on in this request ("" = no plan: the tutor uses anything)
_note: ContextVar[str] = ContextVar("ale_curriculum_note", default="")


PART = 6   # weeks per part (one колоквиум each)


def first_monday(start: date) -> date:
    """The Monday that begins week 1 of a part: the start's own Monday for a Monday / Tuesday start; for a start on
    Wednesday to Sunday the next Monday (those first days belong to week 1 together with the next week)."""
    wd = start.weekday()
    return start - timedelta(days=wd) if wd <= 1 else start + timedelta(days=7 - wd)


def _week_in_part(start: date, today: date) -> int:
    return max(1, (today - first_monday(start)).days // 7 + 1)


def default_parts(start: date) -> tuple[date, date, date]:
    """The usual calendar from part 1's first day: 6 weeks, the колоквиумска недела, 6 weeks (each part ending on a
    Friday). (part1_end, part2_start, part2_end)"""
    m = first_monday(start)
    return m + timedelta(days=39), m + timedelta(days=49), m + timedelta(days=88)


def phase_of(subject: Subject, today: Optional[date] = None) -> Optional[str]:
    """"before" | "part1" | "break" (the колоквиумска недела) | "part2" | "after", or None without a start date."""
    today = today or date.today()
    if not subject.start_date:
        return None
    if today < subject.start_date:
        return "before"
    if subject.part1_end is None or today <= subject.part1_end:
        return "part1"
    if subject.part2_start is None or today < subject.part2_start:
        return "break"
    if subject.part2_end is not None and today > subject.part2_end:
        return "after"
    return "part2"


def week_of(subject: Subject, today: Optional[date] = None) -> Optional[int]:
    """The current week of the plan (1–12; 13 = the semester is over; 0 = not started), or None if unknown. During
    the колоквиумска недела it is 6: the first part's material, nothing new yet."""
    if subject.week_override:
        return max(1, min(WEEKS + 1, subject.week_override))
    today = today or date.today()
    phase = phase_of(subject, today)
    if phase is None:
        return None
    if phase == "before":
        return 0
    if phase == "part1":
        if subject.part1_end is None:            # only a start date: 12 weeks in a row, as before
            return min(WEEKS + 1, _week_in_part(subject.start_date, today))
        return min(PART, _week_in_part(subject.start_date, today))
    if phase == "break":
        return PART
    if phase == "after":
        return WEEKS + 1
    return min(WEEKS, PART + _week_in_part(subject.part2_start, today))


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
            "planned": bool(plan), "phase": None if subject.week_override else phase_of(subject, today)}


def note(p: dict, subject_name: str) -> str:
    """The text the tutor's prompts get ("" if the subject has no plan or no date)."""
    if not p.get("planned") or p.get("week") is None:
        return ""
    week = p["week"]
    covered = "\n".join(f"- week {w}: {t}" for w, t in p["covered"]) or "- (nothing yet: the semester has just started)"
    upcoming = "\n".join(f"- week {w}: {t}" for w, t in p["upcoming"]) or "- (nothing: all the material was taught)"
    when = f"week {week} of {WEEKS}" if week <= WEEKS else "after the last week (everything was taught)"
    if p.get("phase") == "break":
        when += " (the week of the first колоквиум: no new material until week 7)"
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
