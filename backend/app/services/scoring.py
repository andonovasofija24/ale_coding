"""Automatic points (0–100) for a student's confirmed solution, and what the teacher sees about how it was made.

    tests         60 × passed / total                    (every test, hidden ones too, run again on confirming)
    similarity    30 × similarity to the model solution  (0..1, below)
    independence  10 − 0.5 for each use of the AI tutor on the task (at most −10, so never below 0)

Using the tutor is never blocked: past 20 uses it simply brings no more minus. The independence points are given only
when at least one test passes, so an empty or unrelated solution does not get them for free. The teacher of the
subject sees all of it and may change the points.

Similarity is worked out without AI, so it is the same every time and costs nothing. The code is turned into tokens with
the names, numbers and texts made general (renaming a variable or changing a message does not count) and comments
dropped; then two measures are combined:
  - order (60%): how much of the token sequence the two share, in order (difflib);
  - building blocks (40%): how alike the sets of keywords, operators and library calls are (whatever the order).
A correct solution done another way gets fewer of these points — the teacher sees the code next to the model solution
and can correct the points.
"""
import difflib
import re
from collections import Counter
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.ops import Event
from app.models.session import Session, SessionStep

TESTS_POINTS, SIMILARITY_POINTS, INDEPENDENCE_POINTS, PER_AI_USE = 60.0, 30.0, 10.0, 0.5

# the AI calls that count as the tutor's help on a task (the comparison after confirming does not)
TUTOR_OPS = {
    "next_step": "plan",          # the steps of the tutor session
    "evaluate": "check",          # a step checked by the tutor
    "hint": "hint", "task_hint": "hint",
    "explain": "explain",         # failing tests explained
    "task_improve": "improve",    # suggestions to make a passing solution better
    "alternatives": "alternatives",
}

KEYWORDS = set("""
if else elif for while do switch case default break continue return goto try catch finally throw throws raise except
with as pass yield lambda def class struct union enum interface extends implements new delete this self super null
nullptr None true false True False and or not in is int long short char float double bool boolean void string String
var let const function async await import from package using namespace include define public private protected static
final virtual override abstract sealed readonly unsigned signed auto template typename typedef sizeof print println
printf scanf cin cout endl input range len append push_back pop push size length map set list vector dict tuple
System out Scanner nextInt nextLine Math max min abs sqrt sort sorted reverse insert remove get put contains add
SELECT FROM WHERE JOIN LEFT RIGHT INNER OUTER ON GROUP BY ORDER HAVING COUNT SUM AVG MIN MAX AS DISTINCT LIMIT
INSERT UPDATE DELETE INTO VALUES SET CREATE TABLE PRIMARY KEY FOREIGN REFERENCES NOT NULL UNIQUE AND OR IN LIKE
""".split())
KEYWORDS_LOWER = {k.lower() for k in KEYWORDS}

_C_COMMENTS = r"//[^\n]*|/\*.*?\*/"
_COMMENTS = {   # by language; the rest (C, C++, Java, C#, JS, …) use // and /* */
    **{lang: re.compile(r"#[^\n]*") for lang in ("python", "bash", "yaml", "dockerfile", "terraform")},
    "sql": re.compile(r"--[^\n]*|/\*.*?\*/", re.S), "postgresql": re.compile(r"--[^\n]*|/\*.*?\*/", re.S),
    "web": re.compile(r"<!--.*?-->|" + _C_COMMENTS, re.S),
    "prolog": re.compile(r"%[^\n]*|/\*.*?\*/", re.S), "lisp": re.compile(r";[^\n]*"), "asm": re.compile(r";[^\n]*"),
}
_DEFAULT_COMMENTS = re.compile(_C_COMMENTS, re.S)
_TOKEN = re.compile(r"\"(?:\\.|[^\"\\])*\"|'(?:\\.|[^'\\])*'|`[^`]*`|\d+(?:\.\d+)?|[A-Za-z_]\w*|==|!=|<=|>=|&&|\|\||\+\+|--|->|::|<<|>>|\+=|-=|\*=|/=|%=|\S")


def tokens(code: str, language: str = "") -> list[str]:
    """The code as general tokens: names -> ID, numbers -> NUM, texts -> STR; keywords and operators as they are."""
    text = (_COMMENTS.get(language) or _DEFAULT_COMMENTS).sub(" ", code or "")
    text = re.sub(r"^\s*#\s*(include|import|pragma)[^\n]*", "", text, flags=re.M)   # C/C++ headers: not part of the idea
    out = []
    for t in _TOKEN.findall(text):
        if t[0] in "\"'`":
            out.append("STR")
        elif t[0].isdigit():
            out.append("NUM")
        elif t[0].isalpha() or t[0] == "_":
            out.append(t.lower() if t.lower() in KEYWORDS_LOWER else "ID")
        elif t not in "{}();,":
            out.append(t)
    return out


def similarity(student: str, model: str, language: str = "") -> float:
    """0..1: how close the student's code is to the model solution (see the module's notes)."""
    a, b = tokens(student, language), tokens(model, language)
    if not a or not b:
        return 0.0
    order = difflib.SequenceMatcher(None, a, b, autojunk=False).ratio()
    ca = Counter(x for x in a if x not in ("ID", "NUM", "STR"))
    cb = Counter(x for x in b if x not in ("ID", "NUM", "STR"))
    union = sum((ca | cb).values())
    blocks = sum((ca & cb).values()) / union if union else order
    return round(max(0.0, min(1.0, 0.6 * order + 0.4 * blocks)), 3)


def points(passed: int, total: int, sim: float, ai_uses: int) -> dict:
    """The automatic points, by part, and the sum (0–100, in halves)."""
    tests = TESTS_POINTS * passed / total if total else 0.0
    sim_p = SIMILARITY_POINTS * sim
    indep = max(0.0, INDEPENDENCE_POINTS - PER_AI_USE * ai_uses) if passed > 0 else 0.0
    half = lambda x: round(x * 2) / 2   # noqa: E731
    parts = {"tests": half(tests), "similarity": half(sim_p), "independence": half(indep)}
    return {**parts, "total": min(100.0, half(parts["tests"] + parts["similarity"] + parts["independence"]))}


async def tutor_help(db: AsyncSession, user_id, task_id, until: datetime | None = None) -> tuple[int, dict]:
    """How many times the student used the AI tutor on this task (successful calls), and by kind."""
    q = select(Event.operation, func.count()).where(
        Event.kind == "ai", Event.ok.is_(True), Event.user_id == user_id, Event.task_id == task_id,
        Event.operation.in_(list(TUTOR_OPS))).group_by(Event.operation)
    if until is not None:
        q = q.where(Event.created_at <= until)
    by: dict = {}
    for op, n in (await db.execute(q)).all():
        by[TUTOR_OPS[op]] = by.get(TUTOR_OPS[op], 0) + n
    return sum(by.values()), by


async def viz_views(db: AsyncSession, user_id, task_id) -> int:
    return (await db.execute(select(func.count()).where(
        Event.kind == "activity", Event.operation == "viz_view", Event.user_id == user_id, Event.task_id == task_id))).scalar_one()


async def tutor_steps(db: AsyncSession, user_id, task_id) -> tuple[int, int]:
    """Steps completed / planned in the student's latest tutor session on the task (0, 0 without one)."""
    sess = (await db.execute(select(Session).where(Session.user_id == user_id, Session.task_id == task_id)
                             .order_by(Session.updated_at.desc()).limit(1))).scalar_one_or_none()
    if sess is None:
        return 0, 0
    rows = (await db.execute(select(SessionStep.status).where(SessionStep.session_id == sess.id))).scalars().all()
    return sum(1 for s in rows if s == "completed"), len(rows)
