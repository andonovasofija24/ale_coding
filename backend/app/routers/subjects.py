"""
Subjects (предмети) — FINKI's subjects: their practice tasks (posted by the teachers), their 12-week plan (what is
taught when — the AI tutor follows it), and each student's own AI practice. Every student practises every subject
the same; the admin only adds subjects to the catalogue.

  GET    /subjects                     every subject: tasks to practise, how many I finished, whether I teach it
  GET    /subjects/{id}                one subject: its tasks (by week), its plan and teachers, my AI practice tasks
  POST   /subjects/{id}/practice       AI makes a new practice task for me (a teacher: a draft for the subject)
  DELETE /practice/{task_id}           forget one of my AI practice tasks
  PUT    /subjects/{id}/plan           a teacher of the subject: the semester's first day, "we are at week N", the weeks
  GET    /me/subjects                  a teacher: the subjects I teach; PUT /me/subjects (the whole list)
  POST   /admin/subjects               admin: add a subject; PUT / DELETE /admin/subjects/{id}
  GET    /subjects/{id}/student-practice  a teacher of the subject: what the students practise there with AI
  GET    /practice/{task_id}/work      a teacher of the subject: the student's work on one of their AI practice tasks
"""
import uuid
from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import avatar_url
from app.core import access
from app.core.deps import get_current_admin, get_current_user
from app.core.language import Lang, get_language
from app.database import get_db
from app.models.session import Session
from app.models.task import Subject, SubjectTeacher, SubjectWeek, Task
from app.models.user import User, UserProfile
from app.models.focus import FocusSession, FocusSessionTask, StudentSubject
from app.schemas.task import LANGUAGES
from app.services import content, curriculum, limits, observability, practice

router = APIRouter(tags=["subjects"])


def _name(s: Subject, lang: str | None) -> str:
    return (s.name_en or s.name) if lang == "en" else s.name


def _subject_out(s: Subject, lang: str | None) -> dict:
    return {"id": str(s.id), "code": s.code, "finki_code": s.finki_code, "name": _name(s, lang), "name_mk": s.name, "name_en": s.name_en,
            "semester": s.semester, "elective": bool(s.elective), "languages": s.languages or [], "icon": s.icon, "color": s.color,
            "description": s.description, "week": curriculum.week_of(s)}


def _practice_tasks_q(user: User):
    """Tasks to practise: posted (public) code tasks — staff also see the drafts; never someone's AI practice."""
    q = select(Task).where(Task.kind == "code", Task.generated_for.is_(None))
    if not access.is_staff(user):
        q = q.where(Task.is_public.is_(True))
    return q


@router.get("/subjects")
async def list_subjects(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user),
                        lang: Optional[Lang] = Depends(content.reader_language)):
    subjects = (await db.execute(select(Subject).order_by(Subject.semester.is_(None), Subject.semester,
                                                          Subject.position, Subject.name))).scalars().all()
    tq = _practice_tasks_q(user).subquery()
    counts = dict((await db.execute(select(tq.c.subject_id, func.count()).group_by(tq.c.subject_id))).all())
    done = dict((await db.execute(
        select(Task.subject_id, func.count(func.distinct(Session.task_id))).join(Session, Session.task_id == Task.id)
        .where(Session.user_id == user.id, Session.status == "completed").group_by(Task.subject_id))).all())
    generated = dict((await db.execute(select(Task.subject_id, func.count()).where(Task.generated_for == user.id)
                                       .group_by(Task.subject_id))).all())
    started = set((await db.execute(select(Task.subject_id).join(Session, Session.task_id == Task.id)
                                    .where(Session.user_id == user.id).distinct())).scalars())
    mine = await access.my_subject_ids(db, user)
    chosen = await _student_subject_ids(db, user) if user.role == "student" else set()
    # what each subject teaches this week (its plan's current week), for the cards and "this week" on the home page
    now = {s.id: curriculum.week_of(s) for s in subjects}
    titles = {(w.subject_id, w.week): (w.title or "").strip() for w in (await db.execute(
        select(SubjectWeek).where(SubjectWeek.subject_id.in_([i for i, n in now.items() if n and 1 <= n <= 12])))).scalars()}
    out = []
    for s in subjects:
        out.append({**_subject_out(s, lang), "tasks": counts.get(s.id, 0), "done": done.get(s.id, 0),
                    "generated": generated.get(s.id, 0), "teaches": s.id in mine, "chosen": s.id in chosen,
                    "practised": s.id in started or s.id in generated,
                    "week_title": titles.get((s.id, now[s.id]), "")})
    return {"subjects": out, "unsorted": counts.get(None, 0), "can_practice": True}


async def _subject(db: AsyncSession, subject_id) -> Subject:
    s = (await db.execute(select(Subject).where(Subject.id == subject_id))).scalar_one_or_none()
    if s is None:
        raise HTTPException(status_code=404, detail="Subject not found")
    return s


def _task_item(t: Task, lang, progress: dict) -> dict:
    p = progress.get(t.id)
    return {"id": str(t.id), "title": content.title(t, lang), "language": t.language, "created_at": t.created_at.isoformat(),
            "status": p[0] if p else None, "current_step": p[1] if p else None, "is_public": t.is_public,
            "week": t.week}


async def _plan(db: AsyncSession, s: Subject) -> dict:
    weeks = {w.week: w for w in (await db.execute(select(SubjectWeek).where(SubjectWeek.subject_id == s.id))).scalars()}
    now = curriculum.week_of(s)
    iso = lambda d: d.isoformat() if d else None  # noqa: E731
    return {"start_date": iso(s.start_date), "part1_end": iso(s.part1_end), "part2_start": iso(s.part2_start),
            "part2_end": iso(s.part2_end), "phase": None if s.week_override else curriculum.phase_of(s),
            "week_override": s.week_override, "week": now, "weeks": [{"week": n, "title": weeks[n].title if n in weeks else "",
                                    "topics": weeks[n].topics if n in weeks else "",
                                    "state": None if now is None else "done" if n < now else "now" if n == now else "later"}
                                   for n in range(1, curriculum.WEEKS + 1)]}


async def _teachers(db: AsyncSession, s: Subject) -> list[dict]:
    rows = (await db.execute(select(User, UserProfile).join(SubjectTeacher, SubjectTeacher.user_id == User.id)
                             .outerjoin(UserProfile, UserProfile.user_id == User.id)
                             .where(SubjectTeacher.subject_id == s.id).order_by(User.name))).all()
    return [{"user_id": str(u.id), "name": u.name, "title": p.title if p else "", "avatar_version": u.avatar_version,
             "avatar_url": avatar_url(u.id, u.avatar_version)}
            for u, p in rows]


@router.get("/subjects/{subject_id}")
async def subject_detail(subject_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user),
                         lang: Optional[Lang] = Depends(content.reader_language)):
    s = await _subject(db, subject_id)
    teaches = await access.teaches(db, user, s.id)
    tasks = (await db.execute(_practice_tasks_q(user).where(Task.subject_id == s.id)
                              .order_by(Task.week.is_(None), Task.week, Task.created_at))).scalars().all()
    mine = (await db.execute(select(Task).where(Task.generated_for == user.id, Task.subject_id == s.id)
                             .order_by(Task.created_at.desc()))).scalars().all()
    ids = [t.id for t in [*tasks, *mine]]
    progress: dict = {}
    if ids:
        for sess in (await db.execute(select(Session).where(Session.user_id == user.id, Session.task_id.in_(ids))
                                      .order_by(Session.updated_at))).scalars():
            # completed wins over a later restarted session
            if progress.get(sess.task_id, ("",))[0] != "completed":
                progress[sess.task_id] = (sess.status, sess.current_step)
    # FocusLab: the sessions each task was given in (a task stays in the subject after its session ended, marked
    # with the session's name, for practice)
    in_sessions: dict = {}
    if tasks:
        rows = (await db.execute(select(FocusSessionTask.task_id, FocusSession)
                                 .join(FocusSession, FocusSession.id == FocusSessionTask.session_id)
                                 .where(FocusSession.subject_id == s.id, FocusSessionTask.task_id.in_([t.id for t in tasks]))
                                 .order_by(FocusSession.created_at))).all()
        for tid, fs in rows:
            in_sessions.setdefault(tid, []).append({"id": str(fs.id), "title": fs.title, "active": fs.ended_at is None,
                                                   "subject_id": str(s.id)})
    return {**_subject_out(s, lang),
            "tasks": [{**_task_item(t, lang, progress), "sessions": in_sessions.get(t.id, [])} for t in tasks],
            "generated": [_task_item(t, lang, progress) for t in mine], "plan": await _plan(db, s),
            "teachers": await _teachers(db, s), "teaches": teaches, "staff": teaches,
            "can_practice": True, "usage": await limits.usage(user)}


class PracticeIn(BaseModel):
    language: str
    level: Literal["easy", "medium", "hard"] = "medium"
    topic: str = Field("", max_length=300)


@router.post("/subjects/{subject_id}/practice", status_code=201)
async def new_practice_task(subject_id: uuid.UUID, body: PracticeIn, db: AsyncSession = Depends(get_db),
                            user: User = Depends(get_current_user), lang: Lang = Depends(get_language)):
    """A student practises with AI: it writes a whole new task (text, starting code, solution, tests) in this subject,
    with what was taught so far — on the platform's key within the daily allowance, or on their own key. Students
    only (teachers write tasks for everyone in the AI studio of the task form)."""
    if user.role != "student":
        raise HTTPException(status_code=403, detail="practice.studentsOnly")
    s = await _subject(db, subject_id)
    if body.language not in (s.languages or []) or body.language not in LANGUAGES:
        raise HTTPException(status_code=422, detail="This subject has no tasks in that language")
    await limits.ai_allowed(user)
    task = await practice.generate(db, user, s, body.language, body.level, body.topic, lang, for_student=True)
    observability.set_context(task_id=task.id)
    await observability.activity("practice_generate", subject_id=s.id, title=task.title, language=body.language,
                                 level=body.level)
    return {"task_id": str(task.id), "title": task.title}


@router.delete("/practice/{task_id}", status_code=204)
async def delete_practice_task(task_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    t = (await db.execute(select(Task).where(Task.id == task_id, Task.generated_for == user.id))).scalar_one_or_none()
    if t is None:
        raise HTTPException(status_code=404, detail="Task not found")
    await db.execute(delete(Session).where(Session.task_id == t.id))
    await db.delete(t)
    await db.commit()


# ---------------------------------------------------------------------------
# The plan: 12 weeks, what is taught when (the teachers of the subject)
# ---------------------------------------------------------------------------

class WeekIn(BaseModel):
    week: int = Field(ge=1, le=curriculum.WEEKS)
    title: str = Field("", max_length=200)
    topics: str = Field("", max_length=3000)


class PlanIn(BaseModel):
    start_date: Optional[date] = None      # part 1 (weeks 1–6): first and last day
    part1_end: Optional[date] = None
    part2_start: Optional[date] = None     # part 2 (weeks 7–12), after the колоквиумска недела
    part2_end: Optional[date] = None
    week_override: Optional[int] = Field(None, ge=0, le=curriculum.WEEKS + 1)
    weeks: list[WeekIn] = Field(default_factory=list, max_length=curriculum.WEEKS)


@router.put("/subjects/{subject_id}/plan")
async def save_plan(subject_id: uuid.UUID, body: PlanIn, db: AsyncSession = Depends(get_db),
                    user: User = Depends(get_current_user)):
    s = await _subject(db, subject_id)
    await access.require_teaches(db, user, s.id)
    days = [body.start_date, body.part1_end, body.part2_start, body.part2_end]
    given = [d for d in days if d is not None]
    if given and body.start_date is None:
        raise HTTPException(status_code=422, detail="plan.startMissing")
    if any(a >= b for a, b in zip(given, given[1:])):
        raise HTTPException(status_code=422, detail="plan.datesOrder")
    s.start_date, s.part1_end, s.part2_start, s.part2_end = days
    s.week_override = body.week_override or None
    have = {w.week: w for w in (await db.execute(select(SubjectWeek).where(SubjectWeek.subject_id == s.id))).scalars()}
    for w in body.weeks:
        row = have.get(w.week)
        if row is None:
            db.add(SubjectWeek(subject_id=s.id, week=w.week, title=w.title.strip(), topics=w.topics.strip(),
                               updated_by=user.id))
        elif (row.title, row.topics) != (w.title.strip(), w.topics.strip()):
            row.title, row.topics, row.updated_by = w.title.strip(), w.topics.strip(), user.id
    await db.commit()
    await observability.activity("plan_save", subject_id=s.id, week=curriculum.week_of(s))
    return await _plan(db, s)


# ---------------------------------------------------------------------------
# The subjects a teacher teaches (they choose them)
# ---------------------------------------------------------------------------

class MySubjectsIn(BaseModel):
    subject_ids: list[uuid.UUID] = Field(default_factory=list, max_length=200)


async def _student_subject_ids(db: AsyncSession, user: User) -> set:
    return set((await db.execute(select(StudentSubject.subject_id).where(StudentSubject.user_id == user.id))).scalars())


@router.get("/me/subjects")
async def my_subjects(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """A teacher: the subjects they teach; a student: the subjects they take part in (FocusLab sessions)."""
    ids = await _student_subject_ids(db, user) if user.role == "student" else await access.my_subject_ids(db, user)
    return {"subject_ids": [str(x) for x in ids]}


@router.put("/me/subjects")
async def set_my_subjects(body: MySubjectsIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    want = set(body.subject_ids)
    known = set((await db.execute(select(Subject.id).where(Subject.id.in_(want)))).scalars()) if want else set()
    if user.role == "student":
        if not known:
            raise HTTPException(status_code=422, detail="auth.subjectsNeeded")
        have = await _student_subject_ids(db, user)
        for sid in have - known:
            await db.execute(delete(StudentSubject).where(StudentSubject.user_id == user.id, StudentSubject.subject_id == sid))
        for sid in known - have:
            db.add(StudentSubject(user_id=user.id, subject_id=sid))
        await db.commit()
        await observability.activity("my_subjects", count=len(known))
        return {"subject_ids": [str(x) for x in known]}
    if user.role != "teacher":
        raise HTTPException(status_code=403, detail="Only teachers choose the subjects they teach")
    have = await access.my_subject_ids(db, user)
    for sid in have - known:
        await db.execute(delete(SubjectTeacher).where(SubjectTeacher.user_id == user.id, SubjectTeacher.subject_id == sid))
    for sid in known - have:
        db.add(SubjectTeacher(user_id=user.id, subject_id=sid))
    await db.commit()
    await observability.activity("my_subjects", count=len(known))
    return {"subject_ids": [str(x) for x in known]}


class SubjectIn(BaseModel):
    code: str = Field(min_length=1, max_length=20)
    finki_code: Optional[str] = Field(None, max_length=20)   # the official code, e.g. F23L1W020
    name: str = Field(min_length=1, max_length=200)
    name_en: str = Field("", max_length=200)
    semester: Optional[int] = Field(None, ge=1, le=8)
    elective: bool = False   # an elective; with a semester it is listed both there and under "Electives"
    languages: list[str] = Field(default_factory=list, max_length=20)
    icon: str = Field("book-open", max_length=40)
    color: str = Field("#2747C9", pattern=r"^#[0-9A-Fa-f]{6}$")
    description: str = Field("", max_length=5000)


async def _check_finki(db: AsyncSession, code: Optional[str], own_id) -> None:
    code = (code or "").strip()
    if code and (await db.execute(select(Subject.id).where(Subject.finki_code == code, Subject.id != own_id))).first():
        raise HTTPException(status_code=409, detail="A subject with this code already exists")


def _check_langs(langs: list[str]) -> list[str]:
    bad = [x for x in langs if x not in LANGUAGES]
    if bad:
        raise HTTPException(status_code=422, detail="Unknown language")
    return list(dict.fromkeys(langs))


@router.post("/admin/subjects", status_code=201)
async def create_subject(body: SubjectIn, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_admin)):
    if (await db.execute(select(Subject.id).where(Subject.code == body.code.strip()))).first():
        raise HTTPException(status_code=409, detail="A subject with this code already exists")
    pos = (await db.execute(select(func.coalesce(func.max(Subject.position), 0)))).scalar_one() + 1
    await _check_finki(db, body.finki_code, None)
    s = Subject(**{**body.model_dump(), "code": body.code.strip(), "finki_code": (body.finki_code or "").strip() or None,
                   "languages": _check_langs(body.languages),
                   "elective": body.elective or body.semester is None}, position=pos)
    db.add(s)
    await db.commit()
    await observability.activity("subject_create", subject_id=s.id, code=s.code, name=s.name)
    return _subject_out(s, "mk")


@router.put("/admin/subjects/{subject_id}")
async def update_subject(subject_id: uuid.UUID, body: SubjectIn, db: AsyncSession = Depends(get_db),
                         _: User = Depends(get_current_admin)):
    s = await _subject(db, subject_id)
    if (await db.execute(select(Subject.id).where(Subject.code == body.code.strip(), Subject.id != s.id))).first():
        raise HTTPException(status_code=409, detail="A subject with this code already exists")
    await _check_finki(db, body.finki_code, s.id)
    for k, v in body.model_dump().items():
        setattr(s, k, _check_langs(v) if k == "languages" else v.strip() if k == "code" else v)
    s.finki_code = (body.finki_code or "").strip() or None
    s.elective = body.elective or body.semester is None
    await db.commit()
    await observability.activity("subject_update", subject_id=s.id, code=s.code, name=s.name)
    return _subject_out(s, "mk")


@router.delete("/admin/subjects/{subject_id}", status_code=204)
async def delete_subject(subject_id: uuid.UUID, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_admin)):
    s = await _subject(db, subject_id)
    code, name = s.code, s.name
    await db.delete(s)  # the tasks keep existing, without a subject
    await db.commit()
    await observability.activity("subject_delete", subject_id=subject_id, code=code, name=name)


# ---------------------------------------------------------------------------
# Teachers of a subject: what the students practise there with AI
# ---------------------------------------------------------------------------

@router.get("/subjects/{subject_id}/student-practice")
async def student_practice(subject_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user),
                           lang: Optional[Lang] = Depends(content.reader_language)):
    """Every student's AI practice tasks in this subject, with how far they got."""
    s = await _subject(db, subject_id)
    await access.require_teaches(db, user, s.id)
    rows = (await db.execute(select(Task, User).join(User, User.id == Task.generated_for).where(
        Task.subject_id == s.id, Task.generated_for.is_not(None)).order_by(User.name, Task.created_at.desc()))).all()
    progress: dict = {}
    if rows:
        for sess in (await db.execute(select(Session).where(Session.task_id.in_([t.id for t, _ in rows]))
                                      .order_by(Session.updated_at))).scalars():
            if sess.user_id and progress.get(sess.task_id, ("",))[0] != "completed":
                progress[sess.task_id] = (sess.status, sess.current_step)
    students: dict = {}
    for t, u in rows:
        st = students.setdefault(u.id, {"user_id": str(u.id), "name": u.name, "email": u.email, "tasks": []})
        st["tasks"].append({**_task_item(t, lang, progress), "level": None})
    out = list(students.values())
    for st in out:
        st["done"] = sum(1 for x in st["tasks"] if x["status"] == "completed")
    return {"students": out, "tasks": len(rows)}


@router.get("/practice/{task_id}/work")
async def practice_work(task_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """The student's latest work on one of their AI practice tasks: status, steps and code (staff of the subject)."""
    t = (await db.execute(select(Task).where(Task.id == task_id, Task.generated_for.is_not(None)))).scalar_one_or_none()
    if t is None:
        raise HTTPException(status_code=404, detail="Task not found")
    await access.require_teaches(db, user, t.subject_id)
    sess = (await db.execute(select(Session).where(Session.task_id == t.id, Session.user_id == t.generated_for)
                             .order_by(Session.updated_at.desc()).limit(1))).scalar_one_or_none()
    student = (await db.execute(select(User).where(User.id == t.generated_for))).scalar_one()
    steps = []
    if sess is not None:
        from app.models.session import SessionStep
        steps = [{"n": x.step_number, "title": x.title, "status": x.status} for x in (await db.execute(
            select(SessionStep).where(SessionStep.session_id == sess.id).order_by(SessionStep.step_number))).scalars()]
    return {"task_id": str(t.id), "title": t.title, "language": t.language,
            "student": {"user_id": str(student.id), "name": student.name, "email": student.email},
            "status": sess.status if sess else None, "code": sess.current_code if sess else "",
            "updated_at": sess.updated_at.isoformat() + "Z" if sess else None, "steps": steps}
