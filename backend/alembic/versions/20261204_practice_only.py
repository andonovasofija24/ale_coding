"""ALE becomes a practice platform: no courses, labs, colloquia, points, grades, materials, mail, Moodle (LTI) or
elective plans any more. Every subject is practised the same by every student; teachers choose the subjects they
teach, post practice tasks and keep each subject's 12-week plan (what is taught when), which the AI tutor follows.
The visualizations of example tests are made once and kept.

Data in the removed tables is deleted (make a backup first if you need it).

Revision ID: 20261204_practice
Revises: 20261108_elreq
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB, UUID

revision = "20261204_practice"
down_revision = "20261108_elreq"
branch_labels = None
depends_on = None

GONE = ["attendance", "code_comments", "task_grades", "exam_events", "assignment_attempts", "submission_files",
        "submissions", "assignment_tasks", "reminder_log", "email_deliveries", "emails", "material_files",
        "course_materials", "lti_line_items", "lti_contexts", "lti_users", "lti_registrations", "lti_nonces",
        "lti_tool_keys", "lti_platforms", "elective_requests", "elective_choices", "elective_plans", "assignments",
        "course_members", "course_groups", "final_grades", "courses"]


def upgrade():
    for t in GONE:
        op.execute(f'DROP TABLE IF EXISTS "{t}" CASCADE')
    # tasks that were only in a course (not public) become drafts of the staff; nothing else changes for them
    op.add_column("tasks", sa.Column("week", sa.Integer(), nullable=True))
    op.add_column("subjects", sa.Column("start_date", sa.Date(), nullable=True))
    op.add_column("subjects", sa.Column("week_override", sa.Integer(), nullable=True))
    op.create_table(
        "subject_teachers",
        sa.Column("subject_id", UUID(as_uuid=True), sa.ForeignKey("subjects.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
    )
    op.create_table(
        "subject_weeks",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("subject_id", UUID(as_uuid=True), sa.ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("week", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(200), nullable=False, server_default=""),
        sa.Column("topics", sa.Text(), nullable=False, server_default=""),
        sa.Column("updated_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=True),
        sa.UniqueConstraint("subject_id", "week", name="uq_subject_week"),
    )
    op.create_table(
        "test_visualizations",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("test_case_id", UUID(as_uuid=True), sa.ForeignKey("test_cases.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("lang", sa.String(2), nullable=False),
        sa.Column("digest", sa.String(64), nullable=False),
        sa.Column("frames", JSONB(), nullable=False, server_default="[]"),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.UniqueConstraint("test_case_id", "lang", name="uq_test_viz_lang"),
    )
    # a test case goes with its task
    op.execute("ALTER TABLE test_cases DROP CONSTRAINT IF EXISTS test_cases_task_id_fkey")
    op.create_foreign_key("test_cases_task_id_fkey", "test_cases", "tasks", ["task_id"], ["id"], ondelete="CASCADE")
    # the profile asks only for the basics now
    for col in ("office", "consultation_hours", "website", "index_number", "study_program", "email_reminders"):
        op.execute(f'ALTER TABLE user_profiles DROP COLUMN IF EXISTS "{col}"')
    # old account names (professor / assistant) are teacher accounts
    op.execute("UPDATE users SET role = 'teacher' WHERE role IN ('professor', 'assistant')")


def downgrade():
    raise RuntimeError("ALE's courses, grades, Moodle and electives were removed; restore a backup instead")
