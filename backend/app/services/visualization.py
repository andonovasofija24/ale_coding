"""
Visualizations of the visible example tests — made ONCE, when a teacher posts (or changes) a task, in both languages,
and kept in the database: every student sees the same one, at once, and it costs nothing per student.

Made when the task is posted on the key its teacher chose (their own key, or the platform's); one a student opens
that isn't made yet is made on the platform's key — never on a student's own key, since everyone shares the result.
None of it counts towards anyone's daily allowance. If the task or the test changes, a new one is made.
"""
import asyncio
import hashlib
import logging

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import AsyncSessionLocal
from app.models.task import Task, TestCase, TestVisualization
from app.services import agent_service, ai_config, observability

LANGS = ("mk", "en")
_locks: dict[tuple, asyncio.Lock] = {}


def digest(task: Task, tc: TestCase) -> str:
    return hashlib.sha256("\x00".join([
        task.language, task.description, task.model_solution, tc.type, tc.test_code, tc.stdin, tc.expected_output,
    ] + ([task.viz_note] if task.viz_note else [])                       # (no notes: the same digest as before)
      + ([f"test:{tc.viz_note}"] if getattr(tc, "viz_note", "") else [])).encode()).hexdigest()


async def stored(db: AsyncSession, task: Task, tc: TestCase, lang: str):
    row = (await db.execute(select(TestVisualization).where(TestVisualization.test_case_id == tc.id,
                                                            TestVisualization.lang == lang))).scalar_one_or_none()
    if row is None or row.digest != digest(task, tc):
        return None
    return row.frames


def _note(task: Task, tc: TestCase) -> str:
    """The teacher's instructions for this visualization: the task's, then this example's own."""
    parts = [(task.viz_note or "").strip()]
    if (tc.viz_note or "").strip():
        parts.append(f"For this example in particular: {tc.viz_note.strip()}")
    return "\n".join(p for p in parts if p)


async def make(db: AsyncSession, task: Task, tc: TestCase, lang: str, platform: bool = True,
               force: bool = False) -> list[dict]:
    """Make (or remake) and keep the visualization of one test in one language. platform=False: on the key this
    request already uses (the teacher's choice). force: make it again even if a current one is stored (the teacher
    asks for it, e.g. after changing their instructions)."""
    key = (str(tc.id), lang)
    lock = _locks.setdefault(key, asyncio.Lock())
    async with lock:                     # two students opening it at once: it is made only once
        frames = None if force else await stored(db, task, tc, lang)
        if frames is not None:
            return frames
        d = digest(task, tc)
        args = dict(task_requirements=task.description, model_solution=task.model_solution, test_type=tc.type,
                    test_code=tc.test_code, stdin=tc.stdin, expected_output=tc.expected_output,
                    response_language=lang, prog_language=task.language, teacher_note=_note(task, tc))
        await db.commit()                # don't hold the connection while the AI works
        mine = ai_config.personal()
        if platform:
            ai_config.use_personal(None)
        agent_service.uncounted()        # shared by everyone: nobody's daily allowance
        try:
            frames = await agent_service.visualize_test(**args)
        except agent_service.AIUnavailable:
            raise
        except Exception as e:
            raise HTTPException(status_code=502, detail="Could not visualize the test") from e
        finally:
            ai_config.use_personal(mine)
        row = (await db.execute(select(TestVisualization).where(TestVisualization.test_case_id == tc.id,
                                                                TestVisualization.lang == lang))).scalar_one_or_none()
        if row is None:
            db.add(TestVisualization(test_case_id=tc.id, lang=lang, digest=d, frames=frames))
        else:
            row.digest, row.frames = d, frames
        await db.commit()
        return frames


def _visual_tests(tcs: list[TestCase]) -> list[TestCase]:
    return [tc for tc in tcs if not tc.is_hidden and tc.type != "diagram"]


async def status(db: AsyncSession, task: Task) -> dict:
    """How many of a task's visualizations are made: {total, made, tests: [{id, n, made: {mk, en}}]} (visible,
    non-diagram tests × both languages; n = the test's number among the visible ones)."""
    if task.kind != "code":
        return {"total": 0, "made": 0, "tests": []}
    tcs = _visual_tests((await db.execute(select(TestCase).where(TestCase.task_id == task.id)
                                          .order_by(TestCase.order))).scalars().all())
    made, tests = 0, []
    for n, tc in enumerate(tcs, 1):
        per = {lang: await stored(db, task, tc, lang) is not None for lang in LANGS}
        made += sum(per.values())
        tests.append({"id": str(tc.id), "n": n, "made": per})
    return {"total": len(tcs) * len(LANGS), "made": made, "tests": tests}


async def prepare_task(task_id, drafts: bool = False) -> int:
    """Make the missing visualizations of a task's visible tests (both languages), on the key of the request that
    started it (the teacher's choice). Posted tasks; a draft too when its teacher asks (drafts=True), so they can see
    it before posting. Returns how many were made."""
    made = 0
    async with AsyncSessionLocal() as db:
        task = await db.get(Task, task_id)
        if task is None or (not task.is_public and not drafts) or task.kind != "code":
            return 0
        tcs = _visual_tests((await db.execute(select(TestCase).where(TestCase.task_id == task.id)
                                              .order_by(TestCase.order))).scalars().all())
        for tc in tcs:
            for lang in LANGS:
                if await stored(db, task, tc, lang) is None:
                    try:
                        await make(db, task, tc, lang, platform=False)
                        made += 1
                    except Exception:
                        observability.log_event("visualization not made", logging.WARNING, task=str(task.id))
                        return made
    return made


def prepare_in_background(task_id) -> None:
    """After a teacher saves a task: the visualizations are made while they go on working (the background task keeps
    this request's key: the teacher's own one if they chose it)."""
    try:
        asyncio.get_running_loop().create_task(prepare_task(task_id))
    except RuntimeError:
        pass
