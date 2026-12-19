import uuid
from datetime import datetime
from typing import Optional
from typing import Literal

from pydantic import BaseModel, Field, field_validator

LANGUAGES = ("cpp", "c", "java", "python", "javascript", "sql", "postgresql", "typescript", "php", "bash",
             "csharp", "kotlin", "dart", "flutter", "prolog", "lisp", "asm", "web", "uml", "er", "usecase", "state", "activity", "component", "package", "deployment", "relational", "sequence",
             "git", "dockerfile", "yaml", "terraform")  # DevOps (the code runner's app/devops.py)


def _check_language(v):
    if v is not None and v not in LANGUAGES:
        raise ValueError(f"language must be one of {', '.join(LANGUAGES)}")
    return v


class TestCaseCreate(BaseModel):
    type: str  # "code_sample" | "stdin_stdout"
    test_code: str = ""
    stdin: str = ""
    expected_output: str
    is_hidden: bool = False
    order: int = 0


class TestCaseOut(BaseModel):
    id: uuid.UUID
    type: str
    test_code: str
    stdin: str
    expected_output: str
    is_hidden: bool
    order: int
    viz_note: str = ""

    model_config = {"from_attributes": True}


class TestCasePublic(BaseModel):
    """Test case without hidden flag details — used for student view."""
    id: uuid.UUID
    type: str
    test_code: str
    stdin: str
    expected_output: str
    order: int

    model_config = {"from_attributes": True}


class TranslationIn(BaseModel):
    title: str = Field("", max_length=500)
    description: str = Field("", max_length=50_000)


def _check_translations(v):
    if v is None:
        return v
    bad = [k for k in v if k not in ("mk", "en")]
    if bad:
        raise ValueError("translations: only 'mk' and 'en'")
    return v


class TaskCreate(BaseModel):
    title: str
    description: str
    starter_code: str = ""
    model_solution: str = ""
    language: str = "cpp"
    is_public: bool = True  # published for the students (False = a draft only teachers see)
    subject_id: Optional[uuid.UUID] = None  # the FINKI subject (предмет)
    week: Optional[int] = Field(None, ge=1, le=12)  # the week of the subject's plan it belongs to
    viz_note: str = Field("", max_length=2000)   # the teacher's instructions for the visualizations
    test_cases: list[TestCaseCreate] = []
    kind: Literal["code"] = "code"   # every task is solved in the editor with automatic tests
    content_lang: Literal["mk", "en"] = "en"
    translations: dict[str, TranslationIn] = Field(default_factory=dict)
    # existing tasks with the same title/text that are deleted so this one takes their place (else a duplicate is refused)
    replace_ids: list[uuid.UUID] = Field(default_factory=list, max_length=50)

    _lang = field_validator("language")(_check_language)
    _tr = field_validator("translations")(_check_translations)


class TaskUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    starter_code: Optional[str] = None
    model_solution: Optional[str] = None
    language: Optional[str] = None
    is_public: Optional[bool] = None
    subject_id: Optional[str] = None  # "" = no subject
    week: Optional[int] = Field(None, ge=0, le=12)  # 0 = no week
    viz_note: Optional[str] = Field(None, max_length=2000)
    kind: Optional[Literal["code"]] = None
    content_lang: Optional[Literal["mk", "en"]] = None
    translations: Optional[dict[str, TranslationIn]] = None
    replace_ids: list[uuid.UUID] = Field(default_factory=list, max_length=50)   # as in TaskCreate

    _lang = field_validator("language")(_check_language)
    _tr = field_validator("translations")(_check_translations)


class DuplicateCheckIn(BaseModel):
    """The task as it is in the form: which tasks in the bank have the same title or text."""
    title: str = Field("", max_length=500)
    description: str = Field("", max_length=50_000)
    translations: dict[str, TranslationIn] = Field(default_factory=dict)
    exclude_id: Optional[uuid.UUID] = None   # the task being edited


class TaskIdsIn(BaseModel):
    """Several tasks of the bank chosen at once (to see what deleting them removes, or to delete them)."""
    ids: list[uuid.UUID] = Field(min_length=1, max_length=500)


class DuplicateOut(BaseModel):
    id: uuid.UUID
    title: str
    reason: Literal["title", "text"]
    language: str = ""
    subject_id: Optional[uuid.UUID] = None
    week: Optional[int] = None
    created_at: Optional[datetime] = None
    origin: str = "created"
    can_delete: bool = False   # the reader may delete it (to put the new task in its place)


class SuggestTestsIn(BaseModel):
    """Admin: the task as it is in the form (it may not be saved yet)."""
    language: str
    instructions: str = Field("", max_length=2000)   # the teacher's wishes for the tests ("negative numbers, n = 0")
    style: Literal["", "program", "function", "query"] = ""   # how tests call the solution ('' = from the tests/language)
    description: str = Field("", max_length=50_000)
    model_solution: str = Field("", max_length=200_000)
    test_cases: list[TestCaseCreate] = Field(default_factory=list, max_length=100)
    count: int = Field(5, ge=1, le=10)

    _lang = field_validator("language")(_check_language)


class TranslateIn(BaseModel):
    title: str = Field("", max_length=500)
    description: str = Field("", max_length=50_000)
    source: Literal["mk", "en"]
    target: Literal["mk", "en"]


class TaskOut(BaseModel):
    id: uuid.UUID
    title: str
    description: str
    starter_code: str
    language: str
    kind: str = "code"
    subject_id: Optional[uuid.UUID] = None
    week: Optional[int] = None
    viz_note: str = ""
    generated: bool = False  # an AI practice task made for this student
    can_edit: bool = False   # the reader may edit it (the admin, its author, a teacher of its subject)
    created_at: datetime
    test_cases: list[TestCasePublic] = []
    hidden_tests: int = 0  # how many more tests run that the student can't see

    model_config = {"from_attributes": True}


class TaskAdminOut(TaskOut):
    model_solution: str
    is_public: bool = True
    origin: str = "created"        # created / imported / builtin
    replaced: list[dict] = []      # the duplicates this task replaced: [{"title", "created_at", "origin", "replaced_at"}]
    test_cases: list[TestCaseOut] = []
    content_lang: str = "en"
    translations: dict = {}

    model_config = {"from_attributes": True}


class TaskListItem(BaseModel):
    id: uuid.UUID
    title: str
    language: str
    kind: str = "code"
    is_public: bool = True
    subject_id: Optional[uuid.UUID] = None
    week: Optional[int] = None
    created_at: datetime
    origin: str = "created"        # created / imported / builtin
    replaced: list[dict] = []      # the duplicates this task replaced
    can_edit: bool = False         # the reader may change it (the admin, its author, a teacher of its subject)
    # a draft (not posted to students) that is not finished yet: what it still lacks — "text" (no description),
    # "solution" (no model solution), "tests" (no tests), "viz" (examples without their visualizations)
    missing: list[str] = []

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Test-case visualization
# ---------------------------------------------------------------------------

class VizField(BaseModel):
    name: str
    value: str


class VizEntry(BaseModel):
    key: str
    value: str


class VizNode(BaseModel):
    id: str
    label: str
    parent: str = ""
    side: str = "L"
    value: str = ""    # a recursion tree: what the call returned
    state: str = ""    # tree: "active" | "done"; graph: "current" | "frontier" | "visited" | "done"; or ""
    note: str = ""     # graph: a short label (distance, order of visit)


class VizEdge(BaseModel):
    """A graph's edge: label = the weight; state "active" (examined now) | "tree" (chosen) | ""."""
    model_config = {"populate_by_name": True}
    from_: str = Field(alias="from")
    to: str
    label: str = ""
    state: str = ""


class VizRange(BaseModel):
    """A marked part of an array (inclusive): tone "done" | "active" | "muted"."""
    model_config = {"populate_by_name": True}
    from_: int = Field(alias="from")
    to: int
    label: str = ""
    tone: str = "active"


class VizShape(BaseModel):
    """A drawn shape of a canvas (a GUI form, a game scene, a plot)."""
    type: str
    x: float = 0
    y: float = 0
    w: float = 0
    h: float = 0
    r: float = 0
    x2: float = 0
    y2: float = 0
    label: str = ""
    tone: str = "main"
    highlight: bool = False


class VizPointer(BaseModel):
    name: str
    index: int
    axis: str = ""     # matrix: "row" | "col"


class VizGroup(BaseModel):
    """Matrix cells in a lasting state (visited, the current path…), drawn in the tone's colour with a legend."""
    label: str = ""
    tone: str = "visited"   # visited | path | blocked | done
    cells: list[list[int]] = []


class VizStructure(BaseModel):
    name: str
    kind: str  # stack | array | queue | linked | object | value | table | matrix | map | tree | buckets | graph | canvas
    type: str = ""
    items: list[str] = []
    highlight: list[int] = []
    fields: list[VizField] = []
    value: str = ""
    columns: list[str] = []      # table
    rows: list[list[str]] = []   # table, matrix
    cells: list[list[int]] = []  # matrix: [row, col] changed now; buckets: [bucket, position] highlighted
    ranges: list[VizRange] = []  # array: marked parts (sorted, the window, lo..hi)
    id: str = ""                 # object: its identity ("#1") when references to it are shared
    buckets: list[list[str]] = []  # hash table with chaining
    directed: bool = False       # graph
    edges: list[VizEdge] = []    # graph
    width: float = 0             # canvas
    height: float = 0            # canvas
    axes: str = ""               # canvas: "screen" (y down) | "math" (y up)
    shapes: list[VizShape] = []  # canvas
    read: list[list[int]] = []   # matrix: cells only read now
    cursor: list[int] | None = None  # matrix: the cell being processed
    groups: list[VizGroup] = []  # matrix: cells in a lasting state
    row_labels: list[str] = []   # matrix
    col_labels: list[str] = []   # matrix
    entries: list[VizEntry] = []  # map
    nodes: list[VizNode] = []    # tree, graph
    marked: list[str] = []       # tree: highlighted node ids
    pointers: list[VizPointer] = []  # array-like: index variables pointing into it


class VizVariable(BaseModel):
    name: str
    value: str
    changed: bool = False


class VizCondition(BaseModel):
    expr: str
    value: bool


class VizCall(BaseModel):
    """One call on the stack: "fact(n=3)", its own locals, and the call it waits for."""
    call: str
    locals: list[VizField] = []
    waiting: str = ""


class VizReturned(BaseModel):
    call: str
    value: str = ""


class VizFrame(BaseModel):
    line: int
    code: str
    explanation: str
    why: str = ""          # why this moment matters
    tip: str = ""          # an extra informative fact
    focus: str = ""        # the structure being processed right now ("" = none)
    focus_index: int = -1  # the item / row in it
    focus_field: str = ""  # the field (objects)
    structures: list[VizStructure] = []
    output: str = ""
    exception: str = ""
    phase: str = ""                     # the part of the run ("loop: iteration 2 of 5")
    variables: list[VizVariable] = []   # simple locals in scope
    calls: list[VizCall] = []           # call stack, outermost first
    returned: VizReturned | None = None  # the call that just finished, and its value
    condition: VizCondition | None = None

    @field_validator("calls", mode="before")
    @classmethod
    def _calls(cls, v):    # stored before calls had locals: plain strings
        return [{"call": c} if isinstance(c, str) else c for c in (v or [])]


class TestVisualizationOut(BaseModel):
    test_case_id: uuid.UUID
    frames: list[VizFrame]


# ---------------------------------------------------------------------------
# Moodle CodeRunner XML import
# ---------------------------------------------------------------------------

class ImportQuestionPreview(BaseModel):
    index: int
    title: str
    description: str
    starter_code: str
    model_solution: str
    language: str
    coderunner_type: str
    test_cases: list[TestCaseCreate]
    warnings: list[str] = []
    duplicate: bool = False                        # same title/text as a task in the bank or earlier in the file
    duplicates: list[DuplicateOut] = []            # the tasks in the bank it duplicates
    duplicate_of: Optional[int] = None             # the index of an earlier question in the same file it duplicates


class ImportSkipped(BaseModel):
    title: str
    reason: str
    detail: str = ""


class ImportPreviewOut(BaseModel):
    questions: list[ImportQuestionPreview]
    skipped: list[ImportSkipped]
    suggested_subject_id: Optional[uuid.UUID] = None  # by the most common language of the questions (a suggestion)


class ImportCommitIn(BaseModel):
    tasks: list[TaskCreate]
    subject_id: Optional[uuid.UUID] = None  # the subject all imported tasks go to (chosen on the import page)


class ImportCommitOut(BaseModel):
    created: int
    task_ids: list[uuid.UUID]


class RunPreviewIn(BaseModel):
    """Admin: run some code (usually the model solution) against tests that may not be saved yet."""
    language: str
    code: str
    test_cases: list[TestCaseCreate]
    reference_code: str = ""  # web: what visual tests compare with (default: `code` itself)

    _lang = field_validator("language")(_check_language)


class RunPreviewResult(BaseModel):
    actual_output: str
    error: Optional[str] = None
    passed: bool
    expected_output: str = ""
    images: Optional[dict] = None


class RunPreviewOut(BaseModel):
    results: list[RunPreviewResult]


class TaskDraftIn(BaseModel):
    """A teacher's short instructions; the AI writes the task from them (nothing is saved)."""
    instructions: str = Field(..., min_length=3, max_length=4000)
    language: str
    level: Literal["easy", "medium", "hard"] = "medium"
    style: Literal["", "program", "function", "query"] = ""   # '' = the usual one for the language
    subject_id: Optional[uuid.UUID] = None
    week: Optional[int] = Field(None, ge=1, le=12)            # the plan's material up to this week
    lang: Literal["mk", "en"] = "mk"                           # the language the task is written in
    translate: bool = True                                     # also the other language (title + description)

    _lang = field_validator("language")(_check_language)


class VisualizeTestIn(BaseModel):
    """The teacher's instructions for this one example's visualization (None = keep the ones it has)."""
    note: Optional[str] = Field(None, max_length=2000)
