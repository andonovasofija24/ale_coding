"""Students hand in their solution of a task; it is scored automatically; the subject's teachers see the solutions.

Student:  GET  /tasks/{id}/submission           mine (a draft or the final one)
          PUT  /tasks/{id}/submission/draft     "finish later": the code is kept, nothing is scored
          POST /tasks/{id}/submission           confirm it as final: tests run again, points (services/scoring.py);
                                                after this the model solution is shown
          POST /tasks/{id}/submission/compare   the AI compares it with the model solution (one AI call, counted)
Teacher:  GET  /admin/tasks/{id}/solutions      every student's solution of the task, with how it was made
          PUT  /admin/submissions/{id}/score    the teacher changes the points (0–100), with a note
"""
import uuid
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import access
from app.core.deps import get_current_user
from app.core.language import Lang, get_language
from typing import Optional as _Opt
from app.database import get_db
from app.models.session import Session, Submission
from app.models.task import Subject, Task
from app.models.user import User
from app.services import agent_service, content, curriculum, grading, limits, observability, scoring
from app.routers import focus

router = APIRouter(tags=["submissions"])


class CodeIn(BaseModel):
    code: str = Field("", max_length=200_000)


class ConfirmIn(CodeIn):
    # FocusLab: handed in during a session, maybe by a group on one computer (the teammates' e-mails)
    session_id: Optional[uuid.UUID] = None
    teammates: list[str] = Field(default_factory=list, max_length=5)


class ScoreIn(BaseModel):
    score: Optional[float] = Field(None, ge=0, le=100)   # None = back to the automatic points
    note: str = Field("", max_length=2000)


def _iso(d: Optional[datetime]) -> Optional[str]:
    return d.isoformat() + "Z" if d else None


def _out(s: Submission, task: Task, with_model: bool) -> dict:
    final = s.status == "final"
    return {
        "id": str(s.id), "status": s.status, "code": s.code, "updated_at": _iso(s.updated_at), "submitted_at": _iso(s.submitted_at),
        "passed": s.passed, "total": s.total, "similarity": s.similarity, "ai_uses": s.ai_uses, "help": s.help or {},
        "viz_views": s.viz_views, "steps_done": s.steps_done, "steps_total": s.steps_total,
        "auto_score": s.auto_score, "parts": s.parts or {},
        "score": (s.score if s.score is not None else s.auto_score) if final else None,
        "changed_by_teacher": s.score is not None, "score_note": s.score_note,
        "scored_at": _iso(s.scored_at),
        "comparison": s.comparison,
        "model_solution": task.model_solution if final and with_model else None,
        "session_id": str(s.session_id) if s.session_id else None,
        "shared": bool(s.shared_from), "group": s.group_names or [],
    }


async def _mine(db: AsyncSession, user: User, task: Task) -> Optional[Submission]:
    return (await db.execute(select(Submission).where(Submission.user_id == user.id, Submission.task_id == task.id))).scalar_one_or_none()


async def _student_task(db: AsyncSession, user: User, task_id) -> Task:
    task = await access.require_task_access(db, user, task_id)
    if user.role != "student":
        raise HTTPException(status_code=403, detail="submission.studentsOnly")
    return task


@router.get("/tasks/{task_id}/submission")
async def my_submission(task_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    task = await access.require_task_access(db, user, task_id)
    s = await _mine(db, user, task)
    return _out(s, task, with_model=True) if s else None


@router.put("/tasks/{task_id}/submission/draft")
async def save_draft(task_id: uuid.UUID, body: CodeIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """"Finish it another time": the code is kept on the server (any device); nothing is scored."""
    task = await _student_task(db, user, task_id)
    s = await _mine(db, user, task)
    if s is not None and s.status == "final":
        raise HTTPException(status_code=409, detail="submission.final")
    if s is None:
        s = Submission(user_id=user.id, task_id=task.id)
        db.add(s)
    s.code = body.code
    s.updated_at = datetime.utcnow()
    await db.commit()
    return _out(s, task, with_model=False)


@router.post("/tasks/{task_id}/submission")
async def confirm(task_id: uuid.UUID, body: ConfirmIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """The student's final solution: every test (hidden ones too) is run again and the points are worked out. It can't
    be changed afterwards; the tutor and the editor stay open for practice."""
    task = await _student_task(db, user, task_id)
    observability.set_context(task_id=task.id)
    if not body.code.strip():
        raise HTTPException(status_code=422, detail="submission.empty")
    s = await _mine(db, user, task)
    if s is not None and s.status == "final":
        raise HTTPException(status_code=409, detail="submission.final")
    session = None
    mates: list[dict] = []
    if body.session_id is not None:
        session = await focus.for_submission(db, user, body.session_id, task)
        mates = await focus.check_teammates(db, user, session, body.teammates, task.id)
        bad = [m for m in mates if not m["ok"]]
        if bad:   # nothing is handed in until every teammate is right (the form checked them already)
            raise HTTPException(status_code=422, detail={"code": "focus.teammates", "teammates": bad})
    elif body.teammates:
        raise HTTPException(status_code=422, detail="focus.teammatesOnlyInSession")
    try:
        _, results = await grading.run_task_tests(db, task, body.code, user)
    except HTTPException as e:
        if e.status_code != 404:   # 404: a task without tests: only similarity and independence count
            raise
        results = []
    passed, total = sum(1 for r in results if r.passed), len(results)
    now = datetime.utcnow()
    uses, by = await scoring.tutor_help(db, user.id, task.id, until=now)
    sim = scoring.similarity(body.code, task.model_solution or "", task.language)
    pts = scoring.points(passed, total, sim, uses)
    done, planned = await scoring.tutor_steps(db, user.id, task.id)
    s = await _mine(db, user, task)   # read again: the test run gave the connection back
    if s is None:
        s = Submission(user_id=user.id, task_id=task.id)
        db.add(s)
    s.status, s.code, s.submitted_at, s.updated_at = "final", body.code, now, now
    s.passed, s.total, s.similarity, s.ai_uses, s.help = passed, total, sim, uses, by
    s.viz_views = await scoring.viz_views(db, user.id, task.id)
    s.steps_done, s.steps_total = done, planned
    s.auto_score, s.parts = pts["total"], {k: pts[k] for k in ("tests", "similarity", "independence")}
    shared: list[dict] = []
    if session is not None:
        s.session_id = session.id
        await db.flush()
        if mates:
            session = await focus._session(db, session.id)
            shared = await focus.share(db, user, session, s, mates)
    await db.commit()
    await observability.activity("submission_final", score=pts["total"], passed=passed, total=total,
                                 session=bool(session), group=len(shared))
    out = _out(s, task, with_model=True)
    out["shared_with"] = [{"name": m["name"], "email": m["email"]} for m in shared if m.get("shared")]
    return out


@router.post("/tasks/{task_id}/submission/compare")
async def compare(task_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(limits.limit_ai),
                  lang: Lang = Depends(get_language)):
    """After confirming: the AI says how the solution differs from the model one. Made once and kept; it is an AI call
    (counted in the daily allowance on the platform's key) but not the tutor's help: it doesn't change the points."""
    task = await _student_task(db, user, task_id)
    observability.set_context(task_id=task.id)
    s = await _mine(db, user, task)
    if s is None or s.status != "final":
        raise HTTPException(status_code=409, detail="submission.notFinal")
    if not s.comparison:
        await curriculum.use_for_task(db, task)
        try:
            text = await agent_service.compare_solutions(task.title, task.description, s.code, task.model_solution or "",
                                                         lang, task.language)
        except agent_service.AIUnavailable:
            raise
        except Exception as e:
            raise HTTPException(status_code=502, detail="submission.compareFailed") from e
        s = await _mine(db, user, task)
        s.comparison = text
        await db.commit()
    return _out(s, task, with_model=True)


# ---------------------------------------------------------------------------
# The teachers of the task's subject
# ---------------------------------------------------------------------------

async def _may_see(db: AsyncSession, user: User, task: Task) -> None:
    """The teachers of the task's subject and the admin (a task without a subject: its author too)."""
    if access.is_admin(user) or await access.teaches(db, user, task.subject_id):
        return
    if task.subject_id is None and task.created_by == user.id:
        return
    raise HTTPException(status_code=403, detail="solutions.notYours")


@router.get("/admin/tasks/{task_id}/solutions")
async def solutions(task_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user),
                    lang: _Opt[Lang] = Depends(content.reader_language)):
    task = (await db.execute(select(Task).where(Task.id == task_id))).scalar_one_or_none()
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    await _may_see(db, user, task)
    subject = (await db.execute(select(Subject).where(Subject.id == task.subject_id))).scalar_one_or_none() if task.subject_id else None
    rows = (await db.execute(select(Submission, User).join(User, User.id == Submission.user_id)
                             .where(Submission.task_id == task.id).order_by(User.name))).all()
    handed = {u.id for _, u in rows}
    # students who started with the tutor but have neither a draft nor a final solution yet
    started = (await db.execute(select(Session, User).join(User, User.id == Session.user_id).where(
        Session.task_id == task.id, User.role == "student").order_by(Session.updated_at.desc()))).all()
    working, seen = [], set()
    for sess, u in started:
        if u.id in handed or u.id in seen:
            continue
        seen.add(u.id)
        working.append({"student": {"id": str(u.id), "name": u.name, "email": u.email}, "status": "working",
                        "code": sess.current_code, "updated_at": _iso(sess.updated_at)})
    out = []
    for s, u in rows:
        item = {"student": {"id": str(u.id), "name": u.name, "email": u.email}, **_out(s, task, with_model=False)}
        if s.status == "draft":   # how much help so far (the final one keeps what it was when confirmed)
            item["ai_uses"], item["help"] = await scoring.tutor_help(db, u.id, task.id)
            item["viz_views"] = await scoring.viz_views(db, u.id, task.id)
        out.append(item)
    finals = [x for x in out if x["status"] == "final"]
    return {
        "task": {"id": str(task.id), "title": content.title(task, lang), "language": task.language, "week": task.week,
                 "model_solution": task.model_solution, "subject": {"id": str(subject.id), "code": subject.code,
                                                                     "name": subject.name} if subject else None},
        "rules": {"tests": scoring.TESTS_POINTS, "similarity": scoring.SIMILARITY_POINTS,
                  "independence": scoring.INDEPENDENCE_POINTS, "per_ai_use": scoring.PER_AI_USE},
        "solutions": out + working,
        "summary": {"final": len(finals), "drafts": sum(1 for x in out if x["status"] == "draft"), "working": len(working),
                    "average": round(sum(x["score"] for x in finals) / len(finals), 1) if finals else None},
    }


@router.put("/admin/submissions/{submission_id}/score")
async def set_score(submission_id: uuid.UUID, body: ScoreIn, db: AsyncSession = Depends(get_db),
                    user: User = Depends(get_current_user)):
    """The teacher's points after looking at the solution (None: back to the automatic ones). The student sees them."""
    s = (await db.execute(select(Submission).where(Submission.id == submission_id))).scalar_one_or_none()
    if s is None:
        raise HTTPException(status_code=404, detail="Submission not found")
    task = (await db.execute(select(Task).where(Task.id == s.task_id))).scalar_one()
    await _may_see(db, user, task)
    if s.status != "final":
        raise HTTPException(status_code=409, detail="submission.notFinal")
    s.score = round(body.score * 2) / 2 if body.score is not None else None
    s.score_note = body.note.strip() if body.score is not None else ""
    s.scored_by, s.scored_at = (user.id, datetime.utcnow()) if body.score is not None else (None, None)
    await db.commit()
    return _out(s, task, with_model=False)
