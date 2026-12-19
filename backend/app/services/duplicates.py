"""Duplicate tasks in the bank: the same title or the same text (statement) as a task that is already there.

Titles and texts are compared after normalizing (case, punctuation, Markdown/HTML marks and spacing do not count),
in every language the task has (its original and its translation). A text counts only when it is long enough to say
something (a very short statement such as "Solve it." is not compared). Students' AI practice tasks are not in the
bank and are never compared.
"""
import re
import uuid
from datetime import datetime

from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.task import Task
from app.models.session import Session, SessionStep, StepAttempt
from app.models.user import User
from app.core import access

MIN_TEXT = 40   # characters of normalized text before two statements are compared

_TAGS = re.compile(r"<[^>]+>")
_LINKS = re.compile(r"!?\[([^\]]*)\]\([^)]*\)")   # [text](url) -> text
_NON_WORD = re.compile(r"[^\w]+", re.UNICODE)


def norm(text: str | None) -> str:
    """Lower case, no HTML tags or Markdown marks, only letters/digits separated by single spaces."""
    if not text:
        return ""
    t = _LINKS.sub(r"\1", _TAGS.sub(" ", text))
    return " ".join(_NON_WORD.sub(" ", t.lower()).replace("_", " ").split())


def keys(title: str, description: str, translations: dict | None = None) -> tuple[set[str], set[str]]:
    """The normalized titles and texts of a task (every language it has)."""
    titles, texts = set(), set()
    pairs = [(title, description)] + [((v or {}).get("title", ""), (v or {}).get("description", ""))
                                      for v in (translations or {}).values()]
    for ti, de in pairs:
        if (n := norm(ti)):
            titles.add(n)
        if len(n := norm(de)) >= MIN_TEXT:
            texts.add(n)
    return titles, texts


def origin_of(task: Task) -> str:
    """created / imported / builtin (came with ALE)."""
    return "builtin" if task.created_by is None else (task.origin or "created")


async def bank(db: AsyncSession) -> list[Task]:
    return list((await db.execute(select(Task).where(Task.generated_for.is_(None)))).scalars().all())


def match(tasks: list[Task], title: str, description: str, translations: dict | None = None,
          exclude: set | None = None) -> list[tuple[Task, str]]:
    """The tasks among `tasks` with the same title ("title") or else the same text ("text")."""
    titles, texts = keys(title, description, translations)
    out = []
    for t in tasks:
        if exclude and t.id in exclude:
            continue
        ti, te = keys(t.title, t.description, t.translations)
        if titles & ti:
            out.append((t, "title"))
        elif texts & te:
            out.append((t, "text"))
    return out


async def describe(db: AsyncSession, user: User, found: list[tuple[Task, str]]) -> list[dict]:
    """What the teacher sees about each duplicate (and whether they may delete it to put the new one in its place)."""
    return [{
        "id": str(t.id), "title": t.title, "reason": reason, "language": t.language,
        "subject_id": str(t.subject_id) if t.subject_id else None, "week": t.week,
        "created_at": t.created_at.isoformat() if t.created_at else None, "origin": origin_of(t),
        "can_delete": await access.may_edit_task(db, user, t),
    } for t, reason in found]


async def remove(db: AsyncSession, task: Task) -> None:
    """Deletes a task with the students' sessions on it (attempts -> steps -> sessions, in FK order)."""
    session_ids = select(Session.id).where(Session.task_id == task.id)
    await db.execute(delete(StepAttempt).where(StepAttempt.session_id.in_(session_ids)))
    await db.execute(delete(SessionStep).where(SessionStep.session_id.in_(session_ids)))
    await db.execute(delete(Session).where(Session.task_id == task.id))
    await db.delete(task)


def record(task: Task) -> dict:
    """What the new task keeps about a duplicate it replaced."""
    return {"title": task.title, "created_at": task.created_at.isoformat() if task.created_at else None,
            "origin": origin_of(task), "replaced_at": datetime.utcnow().isoformat()}


class Duplicates(Exception):
    """The new task (or the import's task number `index`) duplicates tasks that were not chosen to be replaced."""
    def __init__(self, duplicates: list[dict], index: int | None = None):
        self.duplicates, self.index = duplicates, index


async def resolve(db: AsyncSession, user: User, found: list[tuple[Task, str]], replace_ids, index: int | None = None) -> list[Task]:
    """Checks the duplicates against the ones the teacher chose to replace: each duplicate must be chosen (else
    Duplicates is raised) and they must be allowed to delete it (else PermissionError). Returns the tasks to delete."""
    chosen = {uuid.UUID(str(x)) for x in (replace_ids or [])}
    left = [(t, r) for t, r in found if t.id not in chosen]
    if left:
        raise Duplicates(await describe(db, user, left), index)
    for t, _ in found:
        if not await access.may_edit_task(db, user, t):
            raise PermissionError(str(t.id))
    return [t for t, _ in found]
