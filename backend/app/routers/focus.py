"""
FocusLab — sessions of a subject, held in class: the teacher opens a session with tasks from the bank; the students
who take part in the subject (chosen at sign-up) join and solve them. It starts when it is opened (no set end: the
teacher says it in class and ends it here). Several students may work on one computer under one account: when they
hand in a solution they name their teammates by e-mail, and each teammate gets the same solution and points.

  GET    /focus/active                    the sessions going on now in my subjects (home page)
  GET    /subjects/{id}/focus             a subject's sessions
  POST   /subjects/{id}/focus             a teacher of the subject opens one (title, note, tasks)
  GET    /focus/{id}                      one session: its tasks (with my progress); a teacher: who joined, how far
  PUT    /focus/{id}                      a teacher: change the title / note / tasks
  POST   /focus/{id}/end                  a teacher ends it: no solutions handed in "in the session" after that, but its
                                          tasks stay in the subject, marked with the session's name, for practice
  DELETE /focus/{id}                      a teacher deletes it (the solutions stay, without the session)
  POST   /focus/{id}/join                 a student of the subject joins
  POST   /focus/{id}/teammates            a student: check the teammates' e-mails before handing in
"""
import uuid
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import access
from app.core.deps import get_current_user
from app.database import get_db
from app.models.focus import FocusParticipant, FocusSession, FocusSessionTask, StudentSubject
from app.models.session import Submission
from app.models.task import Subject, Task
from app.models.user import User
from app.services import content, observability

router = APIRouter(tags=["focuslab"])

MAX_TEAMMATES = 5


class SessionIn(BaseModel):
    # the session's name: its tasks keep it in the subject after it ends ("from the session …")
    title: str = Field(min_length=1, max_length=200)
    note: str = Field("", max_length=2000)
    task_ids: list[uuid.UUID] = Field(min_length=1, max_length=30)


class TeammatesIn(BaseModel):
    emails: list[EmailStr] = Field(default_factory=list, max_length=MAX_TEAMMATES)
    task_id: Optional[uuid.UUID] = None


def _iso(d: Optional[datetime]) -> Optional[str]:
    return d.isoformat() + "Z" if d else None


async def _session(db: AsyncSession, sid) -> FocusSession:
    s = (await db.execute(select(FocusSession).where(FocusSession.id == sid))).scalar_one_or_none()
    if s is None:
        raise HTTPException(status_code=404, detail="focus.notFound")
    return s


async def _takes(db: AsyncSession, user: User, subject_id) -> bool:
    return (await db.execute(select(StudentSubject).where(StudentSubject.user_id == user.id,
                                                          StudentSubject.subject_id == subject_id))).first() is not None


async def _may_see(db: AsyncSession, user: User, s: FocusSession) -> bool:
    if access.is_staff(user):
        return True
    return await _takes(db, user, s.subject_id)


async def _task_ids(db: AsyncSession, sid) -> list:
    return list((await db.execute(select(FocusSessionTask.task_id).where(FocusSessionTask.session_id == sid)
                                  .order_by(FocusSessionTask.position))).scalars())


async def _set_tasks(db: AsyncSession, s: FocusSession, ids: list) -> None:
    """The session's tasks, in the given order: posted tasks of the bank (drafts can't be opened by students)."""
    ids = list(dict.fromkeys(ids))
    tasks = {t.id: t for t in (await db.execute(select(Task).where(Task.id.in_(ids)))).scalars()}
    if len(tasks) != len(ids):
        raise HTTPException(status_code=404, detail="Task not found")
    drafts = [content.title(t, None) for t in tasks.values() if not t.is_public or t.generated_for is not None]
    if drafts:
        raise HTTPException(status_code=422, detail={"code": "focus.draftTasks", "titles": drafts})
    await db.execute(delete(FocusSessionTask).where(FocusSessionTask.session_id == s.id))
    for i, tid in enumerate(ids):
        db.add(FocusSessionTask(session_id=s.id, task_id=tid, position=i))


async def _summary(db: AsyncSession, s: FocusSession, user: User, subject: Optional[Subject] = None, lang=None) -> dict:
    n_tasks = (await db.execute(select(func.count()).select_from(FocusSessionTask)
                                .where(FocusSessionTask.session_id == s.id))).scalar_one()
    n_people = (await db.execute(select(func.count()).select_from(FocusParticipant)
                                 .where(FocusParticipant.session_id == s.id))).scalar_one()
    joined = (await db.execute(select(FocusParticipant).where(FocusParticipant.session_id == s.id,
                                                             FocusParticipant.user_id == user.id))).first() is not None
    author = (await db.execute(select(User.name).where(User.id == s.created_by))).scalar_one_or_none() if s.created_by else None
    out = {"id": str(s.id), "subject_id": str(s.subject_id), "title": s.title, "note": s.note,
           "created_at": _iso(s.created_at), "ended_at": _iso(s.ended_at), "active": s.ended_at is None,
           "tasks": n_tasks, "participants": n_people, "joined": joined, "teacher": author or "",
           # which tasks belong to it: a task opened from anywhere (not only from the session) is handed in there
           "task_ids": [str(t) for t in await _task_ids(db, s.id)]}
    if subject is not None:
        out["subject"] = {"id": str(subject.id), "code": subject.code,
                          "name": (subject.name_en or subject.name) if lang == "en" else subject.name,
                          "icon": subject.icon, "color": subject.color}
    return out


# ---------------------------------------------------------------------------
# Lists
# ---------------------------------------------------------------------------

@router.get("/focus/active")
async def active_sessions(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user),
                          lang=Depends(content.reader_language)):
    """Going on now: a student's subjects (the ones they take part in); a teacher's subjects (the ones they teach)."""
    if user.role == "student":
        mine = set((await db.execute(select(StudentSubject.subject_id).where(StudentSubject.user_id == user.id))).scalars())
    elif access.is_admin(user):
        mine = None
    else:
        mine = await access.my_subject_ids(db, user)
    q = select(FocusSession, Subject).join(Subject, Subject.id == FocusSession.subject_id).where(FocusSession.ended_at.is_(None))
    if mine is not None:
        if not mine:
            return {"sessions": []}
        q = q.where(FocusSession.subject_id.in_(mine))
    rows = (await db.execute(q.order_by(FocusSession.created_at.desc()))).all()
    return {"sessions": [await _summary(db, s, user, subj, lang) for s, subj in rows]}


@router.get("/subjects/{subject_id}/focus")
async def subject_sessions(subject_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    subject = (await db.execute(select(Subject).where(Subject.id == subject_id))).scalar_one_or_none()
    if subject is None:
        raise HTTPException(status_code=404, detail="Subject not found")
    staff = await access.teaches(db, user, subject_id)
    takes = user.role == "student" and await _takes(db, user, subject_id)
    rows = (await db.execute(select(FocusSession).where(FocusSession.subject_id == subject_id)
                             .order_by(FocusSession.created_at.desc()))).scalars().all()
    if not staff and not takes:
        rows = []     # a student who doesn't take part in the subject: nothing (they can add it to their subjects)
    # a student of the subject sees every session, ended ones too: their tasks stay there for practice
    return {"sessions": [await _summary(db, s, user) for s in rows], "staff": staff, "takes_part": takes or staff}


# ---------------------------------------------------------------------------
# The teacher
# ---------------------------------------------------------------------------

@router.post("/subjects/{subject_id}/focus", status_code=201)
async def open_session(subject_id: uuid.UUID, body: SessionIn, db: AsyncSession = Depends(get_db),
                       user: User = Depends(get_current_user)):
    await access.require_teaches(db, user, subject_id)
    if not body.title.strip():
        raise HTTPException(status_code=422, detail="focus.titleNeeded")
    s = FocusSession(subject_id=subject_id, title=body.title.strip(), note=body.note.strip(), created_by=user.id)
    db.add(s)
    await db.flush()
    await _set_tasks(db, s, body.task_ids)
    await db.commit()
    await observability.activity("focus_open", tasks=len(body.task_ids))
    return await _summary(db, s, user)


async def _teacher_session(db: AsyncSession, user: User, sid) -> FocusSession:
    s = await _session(db, sid)
    await access.require_teaches(db, user, s.subject_id)
    return s


@router.put("/focus/{sid}")
async def change_session(sid: uuid.UUID, body: SessionIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    s = await _teacher_session(db, user, sid)
    if not body.title.strip():
        raise HTTPException(status_code=422, detail="focus.titleNeeded")
    s.title, s.note = body.title.strip(), body.note.strip()
    await _set_tasks(db, s, body.task_ids)
    await db.commit()
    return await _summary(db, s, user)


@router.post("/focus/{sid}/end")
async def end_session(sid: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """No new solutions in the session; its tasks stay in the subject, marked with its name, for practice."""
    s = await _teacher_session(db, user, sid)
    if s.ended_at is None:
        s.ended_at = datetime.utcnow()
        await db.commit()
        await observability.activity("focus_end")
    return await _summary(db, s, user)


@router.post("/focus/{sid}/reopen")
async def reopen_session(sid: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    s = await _teacher_session(db, user, sid)
    s.ended_at = None
    await db.commit()
    return await _summary(db, s, user)


@router.delete("/focus/{sid}", status_code=204)
async def delete_session(sid: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    s = await _teacher_session(db, user, sid)
    await db.delete(s)
    await db.commit()


# ---------------------------------------------------------------------------
# One session
# ---------------------------------------------------------------------------

@router.get("/focus/{sid}")
async def session_detail(sid: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user),
                         lang=Depends(content.reader_language)):
    s = await _session(db, sid)
    if not await _may_see(db, user, s):
        raise HTTPException(status_code=403, detail="focus.notRegistered")
    subject = (await db.execute(select(Subject).where(Subject.id == s.subject_id))).scalar_one()
    staff = await access.teaches(db, user, s.subject_id)
    ids = await _task_ids(db, s.id)
    tasks = {t.id: t for t in (await db.execute(select(Task).where(Task.id.in_(ids)))).scalars()} if ids else {}
    mine = {x.task_id: x for x in (await db.execute(select(Submission).where(Submission.user_id == user.id,
                                                                            Submission.task_id.in_(ids)))).scalars()} if ids else {}
    out = await _summary(db, s, user, subject, lang)
    out["staff"] = staff
    out["task_list"] = [{
        "id": str(tid), "title": content.title(tasks[tid], lang), "language": tasks[tid].language,
        "status": mine[tid].status if tid in mine else None,
        "score": ((mine[tid].score if mine[tid].score is not None else mine[tid].auto_score)
                  if tid in mine and mine[tid].status == "final" else None),
        "shared": bool(tid in mine and mine[tid].shared_from),
        "group": (mine[tid].group_names or []) if tid in mine else [],
    } for tid in ids if tid in tasks]
    if staff:
        # who joined, and for each task: nothing / working (a draft) / handed in (points, alone or in a group)
        people = (await db.execute(select(User, FocusParticipant).join(FocusParticipant, FocusParticipant.user_id == User.id)
                                   .where(FocusParticipant.session_id == s.id).order_by(FocusParticipant.joined_at))).all()
        subs = (await db.execute(select(Submission).where(Submission.task_id.in_(ids),
                                                          Submission.user_id.in_([u.id for u, _ in people])))).scalars().all() \
            if ids and people else []
        by = {(x.user_id, x.task_id): x for x in subs}
        names = {u.id: u.name for u, _ in people}
        out["people"] = [{
            "id": str(u.id), "name": u.name, "email": u.email, "joined_at": _iso(p.joined_at),
            "via": names.get(p.via, "") if p.via else "",
            "tasks": [{"task_id": str(tid),
                       "status": by[(u.id, tid)].status if (u.id, tid) in by else None,
                       "passed": by[(u.id, tid)].passed if (u.id, tid) in by else 0,
                       "total": by[(u.id, tid)].total if (u.id, tid) in by else 0,
                       "score": ((by[(u.id, tid)].score if by[(u.id, tid)].score is not None else by[(u.id, tid)].auto_score)
                                 if (u.id, tid) in by and by[(u.id, tid)].status == "final" else None),
                       "shared": bool((u.id, tid) in by and by[(u.id, tid)].shared_from),
                       "solution_id": str(by[(u.id, tid)].id) if (u.id, tid) in by else None}
                      for tid in ids if tid in tasks],
        } for u, p in people]
    return out


@router.post("/focus/{sid}/join")
async def join(sid: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    s = await _session(db, sid)
    if user.role != "student":
        raise HTTPException(status_code=403, detail="focus.studentsOnly")
    if user.category != "finki_student" or user.verification != "verified":
        raise HTTPException(status_code=403, detail="focus.finkiOnly")   # FINKI students, confirmed
    if not await _takes(db, user, s.subject_id):
        raise HTTPException(status_code=403, detail="focus.notRegistered")
    if s.ended_at is not None:
        raise HTTPException(status_code=409, detail="focus.ended")
    if (await db.execute(select(FocusParticipant).where(FocusParticipant.session_id == s.id,
                                                       FocusParticipant.user_id == user.id))).first() is None:
        db.add(FocusParticipant(session_id=s.id, user_id=user.id))
        await db.commit()
        await observability.activity("focus_join")
    return await _summary(db, s, user)


# ---------------------------------------------------------------------------
# Teammates (a group on one computer)
# ---------------------------------------------------------------------------

async def check_teammates(db: AsyncSession, user: User, s: FocusSession, emails: list[str], task_id=None) -> list[dict]:
    """Each e-mail: who it is, and whether they can get the solution — a student who takes part in the subject (or a
    confirmed FINKI student sitting in the class who hasn't added it in the app yet: it is added for them when the
    solution is shared), not the one handing in, and (for a task) without their own solution handed in already."""
    out, seen = [], set()
    for raw in emails:
        email = str(raw).strip().lower()
        if not email or email in seen:
            continue
        seen.add(email)
        u = (await db.execute(select(User).where(func.lower(User.email) == email))).scalar_one_or_none()
        reason = None
        if u is None:
            reason = "noAccount"
        elif u.id == user.id:
            reason = "self"
        elif u.role != "student":
            reason = "notStudent"
        elif not await _takes(db, u, s.subject_id) and not (u.category == "finki_student" and u.verification == "verified"):
            reason = "notRegistered"
        elif task_id is not None:
            own = (await db.execute(select(Submission).where(Submission.user_id == u.id, Submission.task_id == task_id))).scalar_one_or_none()
            if own is not None and own.status == "final":
                reason = "handedIn"
        out.append({"email": email, "name": u.name if u else "", "ok": reason is None, "reason": reason,
                    "user_id": str(u.id) if u else None})
    return out


@router.post("/focus/{sid}/teammates")
async def teammates(sid: uuid.UUID, body: TeammatesIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    s = await _session(db, sid)
    if not await _takes(db, user, s.subject_id):
        raise HTTPException(status_code=403, detail="focus.notRegistered")
    return {"teammates": await check_teammates(db, user, s, body.emails, body.task_id)}


async def for_submission(db: AsyncSession, user: User, session_id, task: Task) -> FocusSession:
    """A solution handed in "in a session": the session is going on, the task is one of its, the student joined
    (joining happens here if they haven't)."""
    s = await _session(db, session_id)
    if s.ended_at is not None:
        raise HTTPException(status_code=409, detail="focus.ended")
    if task.id not in await _task_ids(db, s.id):
        raise HTTPException(status_code=422, detail="focus.notInSession")
    if not await _takes(db, user, s.subject_id):
        raise HTTPException(status_code=403, detail="focus.notRegistered")
    if (await db.execute(select(FocusParticipant).where(FocusParticipant.session_id == s.id,
                                                       FocusParticipant.user_id == user.id))).first() is None:
        db.add(FocusParticipant(session_id=s.id, user_id=user.id))
    return s


async def share(db: AsyncSession, user: User, s: FocusSession, original: Submission, mates: list[dict]) -> list[dict]:
    """The group's solution to every teammate: one copy each (the same code, tests, similarity and points), marked as
    shared from the original; they join the session too (added by the one who handed in)."""
    names = [user.name] + [m["name"] for m in mates if m["ok"]]
    original.group_names = names
    done = []
    for m in mates:
        if not m["ok"]:
            done.append({**m, "shared": False})
            continue
        uid = uuid.UUID(m["user_id"])
        copy = (await db.execute(select(Submission).where(Submission.user_id == uid,
                                                          Submission.task_id == original.task_id))).scalar_one_or_none()
        if copy is None:
            copy = Submission(user_id=uid, task_id=original.task_id)
            db.add(copy)
        for f in ("status", "code", "submitted_at", "updated_at", "passed", "total", "similarity", "ai_uses", "help",
                  "viz_views", "steps_done", "steps_total", "auto_score", "parts"):
            setattr(copy, f, getattr(original, f))
        copy.session_id, copy.shared_from, copy.group_names = s.id, original.id, names
        copy.score, copy.score_note, copy.comparison = None, "", ""
        if (await db.execute(select(FocusParticipant).where(FocusParticipant.session_id == s.id,
                                                           FocusParticipant.user_id == uid))).first() is None:
            db.add(FocusParticipant(session_id=s.id, user_id=uid, via=user.id))
        if (await db.execute(select(StudentSubject).where(StudentSubject.user_id == uid,
                                                         StudentSubject.subject_id == s.subject_id))).first() is None:
            db.add(StudentSubject(user_id=uid, subject_id=s.subject_id))   # so they find the solution in the subject
        done.append({**m, "shared": True})
    return done
