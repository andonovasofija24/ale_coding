import uuid
from datetime import date, datetime
from sqlalchemy import Date, String, Text, Boolean, Integer, ForeignKey, DateTime, Enum, LargeBinary, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import JSONB, UUID

from app.database import Base


class Task(Base):
    __tablename__ = "tasks"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    starter_code: Mapped[str] = mapped_column(Text, nullable=False, default="")
    model_solution: Mapped[str] = mapped_column(Text, nullable=False, default="")
    language: Mapped[str] = mapped_column(String(50), default="cpp")
    # Always "code": solved in the editor (code, SQL, web, DevOps files or a diagram) with automatic tests.
    kind: Mapped[str] = mapped_column(String(12), nullable=False, default="code")
    # The language title/description are written in, and translations: {"mk": {"title": ..., "description": ...}}
    content_lang: Mapped[str] = mapped_column(String(2), nullable=False, default="en")
    translations: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    # Public tasks are in the practice collection; a non-public one is a teacher's draft (only staff see it).
    is_public: Mapped[bool] = mapped_column(Boolean, default=True)
    # The week of the subject's plan (1–12) the task belongs to; None = any time.
    week: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # the teacher's instructions for the visualizations (what to show and stress), e.g. "follow the pointer i"
    viz_note: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    # The subject (предмет) the task belongs to; None = not sorted yet.
    subject_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True)
    # An AI practice task made for one student (with their own AI key): only they see it; it is not in the bank.
    generated_for: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    created_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    # "created" (the form / AI studio) or "imported" (Moodle); a task without an author is a built-in one
    origin: Mapped[str] = mapped_column(String(10), nullable=False, default="created", server_default="created")
    # the duplicates deleted when this task was added in their place: [{"title", "created_at", "origin"}]
    replaced: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    test_cases: Mapped[list["TestCase"]] = relationship("TestCase", back_populates="task", cascade="all, delete-orphan", order_by="TestCase.order")


class TestCase(Base):
    __tablename__ = "test_cases"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    task_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("tasks.id"), nullable=False)
    type: Mapped[str] = mapped_column(Enum("code_sample", "stdin_stdout", "diagram", name="test_case_type"), nullable=False)
    test_code: Mapped[str] = mapped_column(Text, default="")
    stdin: Mapped[str] = mapped_column(Text, default="")
    expected_output: Mapped[str] = mapped_column(Text, nullable=False)
    is_hidden: Mapped[bool] = mapped_column(Boolean, default=False)
    order: Mapped[int] = mapped_column(Integer, default=0)
    # the teacher's extra instructions for this example's visualization (on top of the task's viz_note)
    viz_note: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")

    task: Mapped["Task"] = relationship("Task", back_populates="test_cases")


class DiagramUpload(Base):
    """A picture or PDF of a diagram that a student uploaded instead of drawing it in the editor. The AI reading of it
    goes into the editor; when the student submits, the original file is kept with the submission for the teacher."""
    __tablename__ = "diagram_uploads"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    task_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    file_type: Mapped[str] = mapped_column(String(100), nullable=False, default="")
    data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    reading: Mapped[str] = mapped_column(Text, nullable=False, default="")  # the diagram the AI read (JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Subject(Base):
    """A FINKI subject (предмет), e.g. Структурно програмирање. Its practice tasks, its weekly plan (what is taught
    when) and the students' AI practice are grouped by it."""
    __tablename__ = "subjects"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    finki_code: Mapped[str | None] = mapped_column(String(20), unique=True, nullable=True)  # e.g. F23L1W020
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    name_en: Mapped[str] = mapped_column(String(200), default="")
    semester: Mapped[int | None] = mapped_column(Integer, nullable=True)   # the semester it is taught in; None = any
    elective: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")  # изборен
    languages: Mapped[list] = mapped_column(JSONB, default=list)          # what its tasks are written in
    icon: Mapped[str] = mapped_column(String(40), default="book-open")
    color: Mapped[str] = mapped_column(String(9), default="#2747C9")
    description: Mapped[str] = mapped_column(Text, default="")
    position: Mapped[int] = mapped_column(Integer, default=0)
    # The semester in two parts, one per колоквиум: weeks 1–6 from start_date to part1_end, then the колоквиумска
    # недела (not a week of the plan), then weeks 7–12 from part2_start to part2_end (curriculum.week_of).
    start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    part1_end: Mapped[date | None] = mapped_column(Date, nullable=True)
    part2_start: Mapped[date | None] = mapped_column(Date, nullable=True)
    part2_end: Mapped[date | None] = mapped_column(Date, nullable=True)
    # The teachers' "we are at week N" when the class is ahead of / behind the calendar; None = from the date.
    week_override: Mapped[int | None] = mapped_column(Integer, nullable=True)


class SubjectTeacher(Base):
    """A teacher who teaches a subject (they choose it themselves): they post its practice tasks and keep its plan."""
    __tablename__ = "subject_teachers"

    subject_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class SubjectWeek(Base):
    """One week of a subject's plan (a semester has 12): what is taught that week. The AI tutor guides the first
    solution with what was taught up to now; later material only as another solution."""
    __tablename__ = "subject_weeks"
    __table_args__ = (UniqueConstraint("subject_id", "week", name="uq_subject_week"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    subject_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False, index=True)
    week: Mapped[int] = mapped_column(Integer, nullable=False)          # 1..12
    title: Mapped[str] = mapped_column(String(200), default="")         # e.g. "Низи"
    topics: Mapped[str] = mapped_column(Text, default="")               # one per line: "еднодимензионални низи", …
    updated_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class TestVisualization(Base):
    """The step-by-step visualization of one visible example test, made once (when the task is posted) and shown
    the same to every student. `digest` covers everything the trace depends on: an edited task makes a new one."""
    __tablename__ = "test_visualizations"
    __table_args__ = (UniqueConstraint("test_case_id", "lang", name="uq_test_viz_lang"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    test_case_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("test_cases.id", ondelete="CASCADE"), nullable=False, index=True)
    lang: Mapped[str] = mapped_column(String(2), nullable=False)
    digest: Mapped[str] = mapped_column(String(64), nullable=False)
    frames: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
