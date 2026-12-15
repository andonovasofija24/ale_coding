import uuid
from typing import Optional
from dataclasses import asdict

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete, func
from sqlalchemy.orm import selectinload
from pydantic import BaseModel, Field

from app.database import get_db
from app.models.task import Subject, SubjectWeek, Task, TestCase
from app.models.session import Session, SessionStep, StepAttempt
from app.models.user import User
from app.schemas.task import (
    TaskCreate, TaskUpdate, TaskAdminOut, TaskListItem, TestCaseCreate, TestCaseOut,
    ImportPreviewOut, ImportQuestionPreview, ImportSkipped, ImportCommitIn, ImportCommitOut,
    RunPreviewIn, RunPreviewOut, RunPreviewResult, SuggestTestsIn, TaskDraftIn, TranslateIn, VisualizeTestIn,
)
from app.core.language import Lang
from app.services import agent_service, code_runner_client, content, curriculum, diagrams, limits, practice, visualization, viz_html, week_guess
from app.services.coderunner_import import parse_moodle_xml, CoderunnerImportError, MAX_BYTES
from app.core import access
from app.core.access import get_current_staff

# Task authoring (the task bank): teachers (in the subjects they teach) and admins. A posted (public) task's example
# tests get their visualizations made right away (services/visualization.py).
router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/tasks", response_model=list[TaskListItem])
async def list_tasks(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_staff),
    lang: Optional[Lang] = Depends(content.reader_language),
):
    result = await db.execute(select(Task).where(Task.generated_for.is_(None)).order_by(Task.created_at))  # not students' AI practice
    return [TaskListItem.model_validate(t).model_copy(update={"title": content.title(t, lang)}) for t in result.scalars().all()]


async def _subject(db: AsyncSession, subject_id):
    """A subject id that exists (or None)."""
    if not subject_id:
        return None
    from app.models.task import Subject
    try:
        sid = uuid.UUID(str(subject_id))
    except ValueError:
        raise HTTPException(status_code=422, detail="Subject not found")
    if not (await db.execute(select(Subject.id).where(Subject.id == sid))).first():
        raise HTTPException(status_code=422, detail="Subject not found")
    return sid


async def _may_edit(db: AsyncSession, user: User, task: Task) -> None:
    """The admin, the task's author, or a teacher of its subject."""
    if not await access.may_edit_task(db, user, task):
        raise HTTPException(status_code=403, detail="task.notYours")


async def _task_for_edit(db: AsyncSession, user: User, task_id) -> Task:
    task = (await db.execute(select(Task).where(Task.id == task_id))).scalar_one_or_none()
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    await _may_edit(db, user, task)
    return task


async def _admin_out(db: AsyncSession, task_id) -> TaskAdminOut:
    task = (await db.execute(select(Task).options(selectinload(Task.test_cases)).where(Task.id == task_id))).scalar_one()
    out = TaskAdminOut.model_validate(task)
    return out





@router.post("/tasks", response_model=TaskAdminOut, status_code=201)
async def create_task(
    data: TaskCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_staff),
):
    subject_id = await _subject(db, data.subject_id)
    if subject_id is not None:
        await access.require_teaches(db, current_user, subject_id)
    task = Task(
        title=data.title,
        description=data.description,
        starter_code=data.starter_code,
        model_solution=data.model_solution,
        language=data.language,
        is_public=data.is_public and data.kind == "code",  # only code tasks are in the practice collection
        subject_id=subject_id,
        week=data.week,
        viz_note=data.viz_note.strip(),
        created_by=current_user.id,
        kind=data.kind,
        content_lang=data.content_lang,
        translations={k: v.model_dump() for k, v in data.translations.items() if v.title or v.description},
    )
    db.add(task)
    await db.flush()

    for i, tc in enumerate(data.test_cases):
        test_case = TestCase(
            task_id=task.id,
            type=tc.type,
            test_code=tc.test_code,
            stdin=tc.stdin,
            expected_output=tc.expected_output,
            is_hidden=tc.is_hidden,
            order=tc.order if tc.order else i,
        )
        db.add(test_case)

    await db.commit()
    if task.is_public:
        visualization.prepare_in_background(task.id)
    return await _admin_out(db, task.id)


@router.get("/tasks/{task_id}", response_model=TaskAdminOut)
async def get_task(
    task_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_staff),
):
    result = await db.execute(select(Task.id).where(Task.id == task_id))
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return await _admin_out(db, task_id)


@router.put("/tasks/{task_id}", response_model=TaskAdminOut)
async def update_task(
    task_id: str,
    data: TaskUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_staff),
):
    result = await db.execute(
        select(Task).options(selectinload(Task.test_cases)).where(Task.id == task_id)
    )
    task = result.scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    await _may_edit(db, current_user, task)

    values = data.model_dump(exclude_none=True)
    if "subject_id" in values:
        values["subject_id"] = await _subject(db, values["subject_id"] or None)
        if values["subject_id"] is not None and values["subject_id"] != task.subject_id:
            await access.require_teaches(db, current_user, values["subject_id"])
    if "week" in values:
        values["week"] = values["week"] or None
    if "translations" in values:
        values["translations"] = {k: v for k, v in values["translations"].items() if v.get("title") or v.get("description")}
    for field, val in values.items():
        setattr(task, field, val)
    if task.kind != "code":
        task.is_public = False
    await db.commit()
    if task.is_public:
        visualization.prepare_in_background(task.id)
    return await _admin_out(db, task.id)


@router.post("/tasks/translate")
async def translate(body: TranslateIn, _: User = Depends(get_current_staff)):
    """A draft translation (MK <-> EN) of a task's title and description, for the author to check and save."""
    agent_service.uncounted()   # a teacher preparing a task: not counted in the daily allowance
    if body.source == body.target:
        raise HTTPException(status_code=422, detail="Choose another language")
    if not (body.title.strip() or body.description.strip()):
        raise HTTPException(status_code=422, detail="Nothing to translate")
    try:
        return await agent_service.translate_task(body.title, body.description, body.source, body.target)
    except agent_service.AIUnavailable:
        raise
    except Exception as e:
        raise HTTPException(status_code=502, detail="Could not translate") from e


class WeekTaskIn(BaseModel):
    title: str = Field("", max_length=300)
    description: str = Field("", max_length=50_000)
    model_solution: str = Field("", max_length=100_000)
    language: str = Field("", max_length=30)


class SuggestWeeksIn(BaseModel):
    tasks: list[WeekTaskIn] = Field(min_length=1, max_length=200)


@router.post("/subjects/{subject_id}/suggest-weeks")
async def suggest_weeks(subject_id: uuid.UUID, body: SuggestWeeksIn, db: AsyncSession = Depends(get_db),
                        _: User = Depends(get_current_staff)):
    """The week of the subject's plan each task belongs to: the last week among those where the terms of its text and
    of its model solution are taught (week_guess, no AI, no key). It fills in the week field; the teacher changes it.
    Nothing is saved here."""
    s = await db.get(Subject, subject_id)
    if s is None:
        raise HTTPException(status_code=404, detail="Subject not found")
    weeks = (await db.execute(select(SubjectWeek).where(SubjectWeek.subject_id == s.id))).scalars().all()
    plan = [(w.week, w.title or "", w.topics or "") for w in weeks if (w.title or w.topics or "").strip()]
    if not plan:
        raise HTTPException(status_code=422, detail="weekGuess.noPlan")
    titles = {w.week: (w.title or "").strip() for w in weeks}
    out = []
    for t in body.tasks:
        g = week_guess.guess(plan, t.title, t.description, t.model_solution, t.language)
        out.append({"week": g["week"], "title": titles.get(g["week"], "") if g["week"] else "", "terms": g["terms"]})
    return {"suggestions": out}


@router.post("/tasks/ai-draft")
async def ai_draft(body: TaskDraftIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_staff)):
    """From the teacher's short instructions the AI writes the task: title, description, starter code and a model
    solution (and the other language's title and description). Within the subject's material up to the chosen week.
    Nothing is saved — it fills the form. A teacher preparing a task: not counted in the daily allowance."""
    await limits.ai_allowed_per_minute(user)
    agent_service.uncounted()
    subject_name = ""
    if body.subject_id:
        s = await db.get(Subject, body.subject_id)
        if s is None:
            raise HTTPException(status_code=404, detail="Subject not found")
        await access.require_teaches(db, user, s.id)
        subject_name = s.name
        curriculum.use(await curriculum.note_for(db, s, body.week))
    style = body.style or practice.task_kind(body.language)
    try:
        draft = await agent_service.draft_task(body.instructions, body.language, style, body.level, subject_name, body.lang)
    except agent_service.AIUnavailable:
        raise
    except Exception as e:
        raise HTTPException(status_code=502, detail="ai.draftFailed") from e
    out = {**draft, "style": style, "translation": None}
    if body.translate and draft["description"]:
        other = "en" if body.lang == "mk" else "mk"
        try:
            out["translation"] = {"lang": other, **await agent_service.translate_task(draft["title"], draft["description"], body.lang, other)}
        except Exception:
            pass   # the teacher can translate later
    return out


@router.post("/tasks/suggest-tests")
async def suggest_tests(body: SuggestTestsIn, _: User = Depends(get_current_staff)):
    """AI drafts new tests from the description and the model solution. Each draft is run on the model solution
    right away: its expected output is what the solution really prints, and a test the solution fails is marked,
    so the author only keeps tests that are right. Nothing is saved here."""
    agent_service.uncounted()
    if not body.description.strip():
        raise HTTPException(status_code=422, detail="Write the task description first")
    kind = body.style or ("program" if body.test_cases and all(t.type == "stdin_stdout" for t in body.test_cases)
                          else practice.task_kind(body.language) if not body.test_cases else "function")
    try:
        drafts = await agent_service.suggest_tests(body.description, body.language, body.model_solution,
                                                   [t.model_dump() for t in body.test_cases], kind, body.count,
                                                   instructions=body.instructions)
    except agent_service.AIUnavailable:
        raise
    except Exception as e:
        raise HTTPException(status_code=502, detail="Could not suggest tests") from e
    for d in drafts:
        d["checked"] = None  # not run (no model solution)
    if body.model_solution.strip() and drafts:
        try:
            results = await code_runner_client.run_tests(
                body.model_solution, [{k: d[k] for k in ("type", "test_code", "stdin", "expected_output")} for d in drafts],
                body.language, body.model_solution)
        except Exception:
            results = []
        for d, r in zip(drafts, results):
            visual = body.language == "web" and "visual" in d["test_code"].split("\n", 1)[0].lower()
            if r.error:
                d["checked"], d["error"] = False, r.error[:1000]
            else:
                if not visual:
                    d["expected_output"] = r.actual_output  # what the model solution really prints
                d["checked"] = True
    return {"tests": drafts}


# ---------------------------------------------------------------------------
# Visualizations of a posted task: how many are made, and "make them now" (on the key the teacher chose)
# ---------------------------------------------------------------------------

async def _editable(db: AsyncSession, user: User, task_id: str) -> Task:
    task = await db.get(Task, uuid.UUID(str(task_id)))
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    await _may_edit(db, user, task)
    return task


@router.get("/tasks/{task_id}/visualizations")
async def visualizations_status(task_id: str, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_staff)):
    task = await _editable(db, user, task_id)
    return {**await visualization.status(db, task), "public": bool(task.is_public)}


@router.post("/tasks/{task_id}/visualizations")
async def make_visualizations(task_id: str, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_staff)):
    """The teacher makes the visualizations of the example tests — once; they are stored and every student sees the
    same ones (also for a draft, to see it before posting; the missing ones are also made when the task is posted).
    On the teacher's chosen key; never counted in the daily allowance."""
    task = await _editable(db, user, task_id)
    await limits.ai_allowed_per_minute(user)
    await db.commit()
    await visualization.prepare_task(task.id, drafts=True)
    db.expire_all()
    await db.refresh(task)   # made in another session: read it again (async)
    out = await visualization.status(db, task)
    if out["made"] < out["total"]:
        raise HTTPException(status_code=502, detail="viz.makeFailed")
    return {**out, "public": bool(task.is_public)}


@router.post("/tasks/{task_id}/test-cases/{tc_id}/visualize")
async def visualize_test_now(task_id: str, tc_id: str, body: Optional[VisualizeTestIn] = None,
                             db: AsyncSession = Depends(get_db), user: User = Depends(get_current_staff)):
    """The teacher (re)makes one example test's visualization, in both languages, following the task's instructions
    for the visualizations and this example's own (`note`: e.g. something forgotten; kept with the test) — it
    replaces the stored one, and that is what students see. Before or after publishing. On the teacher's chosen key;
    never counted in the daily allowance."""
    task = await _editable(db, user, task_id)
    tc = await db.get(TestCase, uuid.UUID(str(tc_id)))
    if tc is None or tc.task_id != task.id or tc.is_hidden or tc.type == "diagram":
        raise HTTPException(status_code=404, detail="Test case not found")
    if body is not None and body.note is not None:
        tc.viz_note = body.note.strip()
        await db.commit()
    await limits.ai_allowed_per_minute(user)
    made = {}
    for lang in visualization.LANGS:
        try:
            await visualization.make(db, task, tc, lang, platform=False, force=True)
            made[lang] = True
        except Exception:
            made[lang] = False
    if not all(made.values()):
        raise HTTPException(status_code=502, detail="viz.makeFailed")
    return {"test_case_id": str(tc.id), "made": made}


@router.get("/tasks/{task_id}/test-cases/{tc_id}/visualization.html")
async def visualization_html(task_id: str, tc_id: str, lang: str = "mk", db: AsyncSession = Depends(get_db),
                             user: User = Depends(get_current_staff)):
    """A stored visualization as one self-contained HTML file (it opens in any browser, without ALE)."""
    task = await _editable(db, user, task_id)
    tc = await db.get(TestCase, uuid.UUID(str(tc_id)))
    if tc is None or tc.task_id != task.id or tc.is_hidden:
        raise HTTPException(status_code=404, detail="Test case not found")
    lang = "en" if lang == "en" else "mk"
    frames = await visualization.stored(db, task, tc, lang)
    if frames is None:
        raise HTTPException(status_code=404, detail="viz.notReady")
    n = next((t["n"] for t in (await visualization.status(db, task))["tests"] if t["id"] == str(tc.id)), 1)
    html = viz_html.render(task.title, n, tc, frames, lang)
    name = f"visualization-{n}-{lang}.html"
    return Response(html, media_type="text/html; charset=utf-8", headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.delete("/tasks/{task_id}", status_code=204)
async def delete_task(
    task_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_staff),
):
    task = await _task_for_edit(db, current_user, task_id)
    # Students' sessions on this task go with it (attempts -> steps -> sessions, in FK order).
    session_ids = select(Session.id).where(Session.task_id == task.id)
    await db.execute(delete(StepAttempt).where(StepAttempt.session_id.in_(session_ids)))
    await db.execute(delete(SessionStep).where(SessionStep.session_id.in_(session_ids)))
    await db.execute(delete(Session).where(Session.task_id == task.id))
    await db.delete(task)
    await db.commit()


@router.get("/tasks/{task_id}/usage")
async def task_usage(
    task_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_staff),
):
    """How much student work a delete would remove (shown in the confirmation)."""
    row = (await db.execute(
        select(func.count(Session.id), func.count(func.distinct(Session.user_id))).where(Session.task_id == task_id)
    )).one()
    return {"sessions": row[0], "students": row[1]}


@router.post("/tasks/{task_id}/test-cases", response_model=TestCaseOut, status_code=201)
async def add_test_case(
    task_id: str,
    data: TestCaseCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_staff),
):
    task = await _task_for_edit(db, current_user, task_id)

    tc = TestCase(
        task_id=task_id,
        type=data.type,
        test_code=data.test_code,
        stdin=data.stdin,
        expected_output=data.expected_output,
        is_hidden=data.is_hidden,
        order=data.order,
    )
    db.add(tc)
    await db.commit()
    await db.refresh(tc)
    if task.is_public:
        visualization.prepare_in_background(task.id)
    return TestCaseOut.model_validate(tc)


@router.put("/tasks/{task_id}/test-cases/{tc_id}", response_model=TestCaseOut)
async def update_test_case(
    task_id: str,
    tc_id: str,
    data: TestCaseCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_staff),
):
    task = await _task_for_edit(db, current_user, task_id)
    tc = (await db.execute(
        select(TestCase).where(TestCase.id == tc_id, TestCase.task_id == task_id)
    )).scalar_one_or_none()
    if not tc:
        raise HTTPException(status_code=404, detail="Test case not found")
    tc.type, tc.test_code, tc.stdin = data.type, data.test_code, data.stdin
    tc.expected_output, tc.is_hidden, tc.order = data.expected_output, data.is_hidden, data.order
    await db.commit()
    await db.refresh(tc)
    if task.is_public:
        visualization.prepare_in_background(task.id)
    return TestCaseOut.model_validate(tc)


@router.delete("/tasks/{task_id}/test-cases/{tc_id}", status_code=204)
async def delete_test_case(
    task_id: str,
    tc_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_staff),
):
    await _task_for_edit(db, current_user, task_id)
    result = await db.execute(
        select(TestCase).where(TestCase.id == tc_id, TestCase.task_id == task_id)
    )
    tc = result.scalar_one_or_none()
    if not tc:
        raise HTTPException(status_code=404, detail="Test case not found")
    await db.delete(tc)
    await db.commit()


@router.get("/languages")
async def installed_languages(_: User = Depends(get_current_staff)):
    """Languages the code runner can run (what is installed in its image), for the task form."""
    import httpx
    from app.config import settings
    try:
        async with httpx.AsyncClient(timeout=5) as c:
            r = await c.get(f"{settings.CODE_RUNNER_URL}/health")
        return {"languages": r.json().get("languages", []) + list(diagrams.KINDS), "runner": True}
    except Exception:
        return {"languages": list(diagrams.KINDS), "runner": False}


@router.post("/run-preview", response_model=RunPreviewOut)
async def run_preview(body: RunPreviewIn, _: User = Depends(get_current_staff)):
    """Run code (normally the model solution) on the form's tests, so expected outputs can be filled in
    from what the solution really prints, and the author sees at once if the solution doesn't pass."""
    if not body.test_cases:
        return RunPreviewOut(results=[])
    try:
        results = await code_runner_client.run_tests(
            body.code,
            [{"type": t.type, "test_code": t.test_code, "stdin": t.stdin, "expected_output": t.expected_output}
             for t in body.test_cases],
            body.language, body.reference_code or body.code,
        )
    except code_runner_client.RunnerBusy:
        raise HTTPException(status_code=503, detail="Code runner is busy", headers={"Retry-After": "10"})
    return RunPreviewOut(results=[RunPreviewResult(actual_output=r.actual_output, error=r.error, passed=r.passed,
                                                   expected_output=r.expected_output, images=r.images)
                                  for r in results])


# ---------------------------------------------------------------------------
# Import from Moodle CodeRunner (Moodle XML export)
# Two steps so the admin can review before anything is saved:
#   1. preview: parse the uploaded file, return what would be created (nothing is saved)
#   2. commit:  create the tasks the admin selected, in one transaction
# ---------------------------------------------------------------------------

_IMPORT_ERRORS = {
    "tooLarge": "Import file too large",
    "notXml": "Import file is not valid XML",
    "notMoodle": "Import file is not a Moodle XML export",
    "noQuestions": "Import file contains no questions",
}


@router.post("/import/coderunner/preview", response_model=ImportPreviewOut)
async def import_coderunner_preview(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_staff),
):
    data = await file.read(MAX_BYTES + 1)
    try:
        questions, skipped = parse_moodle_xml(data)
    except CoderunnerImportError as e:
        raise HTTPException(status_code=400, detail=_IMPORT_ERRORS[e.code])

    existing = {t.strip().lower() for t in (await db.execute(select(Task.title))).scalars().all()}
    seen: set[str] = set()
    out = []
    for q in questions:
        key = q.title.strip().lower()
        d = asdict(q)
        d["duplicate"] = key in existing or key in seen
        seen.add(key)
        out.append(ImportQuestionPreview(**d))
    return ImportPreviewOut(questions=out, skipped=[ImportSkipped(**asdict(s)) for s in skipped],
                            suggested_subject_id=await _suggested_subject(db, [q.language for q in questions]))


async def _suggested_subject(db: AsyncSession, languages: list[str]):
    """The usual subject of the most common language (C → СП, C++ → ООП, …): only a suggestion, the admin chooses."""
    from collections import Counter
    from app.data.subjects import DEFAULT_FOR
    if not languages:
        return None
    code = DEFAULT_FOR.get(Counter(languages).most_common(1)[0][0])
    return (await db.execute(select(Subject.id).where(Subject.code == code))).scalar_one_or_none() if code else None


@router.post("/import/commit", response_model=ImportCommitOut, status_code=201)
async def import_commit(
    body: ImportCommitIn,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_staff),
):
    if not body.tasks:
        raise HTTPException(status_code=400, detail="Nothing selected to import")
    if len(body.tasks) > 200:
        raise HTTPException(status_code=400, detail="Too many tasks in one import")

    subject_id = await _subject(db, body.subject_id)
    ids = []
    for data in body.tasks:
        if any(tc.type not in ("code_sample", "stdin_stdout") for tc in data.test_cases):
            raise HTTPException(status_code=400, detail="Invalid test case type")
        task = Task(
            title=data.title,
            description=data.description,
            starter_code=data.starter_code,
            model_solution=data.model_solution,
            language=data.language,
            created_by=current_user.id,
            subject_id=subject_id,
            week=data.week if subject_id else None,   # the week the importer chose (or accepted from the AI)
        )
        db.add(task)
        await db.flush()
        for i, tc in enumerate(data.test_cases):
            db.add(TestCase(
                task_id=task.id,
                type=tc.type,
                test_code=tc.test_code,
                stdin=tc.stdin,
                expected_output=tc.expected_output,
                is_hidden=tc.is_hidden,
                order=i,
            ))
        ids.append(task.id)

    await db.commit()  # all or nothing
    return ImportCommitOut(created=len(ids), task_ids=ids)
