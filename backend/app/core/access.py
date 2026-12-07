"""
Who may do what. ALE is a practice platform.

Accounts (users.role): student | teacher | admin — the e-mail decides at sign-up (core/accounts.py).
    student — practises every subject the same: every task the teachers posted, and their own AI practice tasks
    teacher — chooses the subjects they teach; there they post practice tasks and keep the 12-week plan
    admin   — adds subjects to the catalogue; AI settings, people, logs; can do what any teacher can
"""
from fastapi import Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user
from app.models.task import SubjectTeacher, Task
from app.models.user import User

STAFF_ROLES = ("teacher", "admin")


def is_staff(user: User) -> bool:
    return user.role in STAFF_ROLES


def is_admin(user: User) -> bool:
    return user.role == "admin"


async def get_current_staff(user: User = Depends(get_current_user)) -> User:
    """Task authors: teachers and admins."""
    if not is_staff(user):
        raise HTTPException(status_code=403, detail="Staff access required")
    return user


def require_admin(user: User) -> None:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Only the administrator can do this")


async def my_subject_ids(db: AsyncSession, user: User) -> set:
    """The subjects a teacher teaches (chosen by themself)."""
    return set((await db.execute(select(SubjectTeacher.subject_id).where(SubjectTeacher.user_id == user.id))).scalars())


async def teaches(db: AsyncSession, user: User, subject_id) -> bool:
    """May this person post tasks and keep the plan of this subject? The admin: always; a teacher: if they teach it."""
    if is_admin(user):
        return True
    if user.role != "teacher" or subject_id is None:
        return False
    return (await db.execute(select(SubjectTeacher).where(SubjectTeacher.user_id == user.id,
                                                          SubjectTeacher.subject_id == subject_id))).first() is not None


async def require_teaches(db: AsyncSession, user: User, subject_id) -> None:
    if not await teaches(db, user, subject_id):
        raise HTTPException(status_code=403, detail="subject.notYours")


async def may_edit_task(db: AsyncSession, user: User, task: Task) -> bool:
    """The admin, the task's author, or a teacher of its subject."""
    if is_admin(user):
        return True
    if not is_staff(user):
        return False
    return task.created_by == user.id or await teaches(db, user, task.subject_id)


async def can_access_task(db: AsyncSession, user: User, task: Task) -> bool:
    """Everyone practises every posted (public) task; an AI practice task only its student; drafts only staff."""
    if task.generated_for is not None:
        return task.generated_for == user.id or is_admin(user)
    return task.is_public or is_staff(user)


async def require_task_access(db: AsyncSession, user: User, task_id) -> Task:
    task = (await db.execute(select(Task).where(Task.id == task_id))).scalar_one_or_none()
    if task is None or not await can_access_task(db, user, task):
        raise HTTPException(status_code=404, detail="Task not found")
    return task
