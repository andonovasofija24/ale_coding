"""FocusLab and account recovery.

- users.recovery_question / recovery_answer_hash: a secret word the person chose (a hobby, a pet, a book…); with it
  a forgotten password can be set again (the answer is stored hashed, like a password).
- student_subjects: the subjects a student takes part in (FocusLab sessions); chosen at sign-up.
- focus_sessions / focus_session_tasks / focus_participants: a teacher opens a session of a subject with tasks from the
  bank; the subject's students join; the teacher ends it (its end is said in class, not set in advance).
- task_solutions.session_id / shared_from / group_names: a solution handed in during a session, possibly by a group
  working on one computer; the teammates (by e-mail) get the same solution and points (shared_from = the original).

Revision ID: 20261219_focuslab
Revises: 20261218_submissions
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "20261219_focuslab"
down_revision = "20261218_submissions"
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)


def upgrade():
    op.add_column("users", sa.Column("recovery_question", sa.String(40), nullable=False, server_default=""))
    op.add_column("users", sa.Column("recovery_answer_hash", sa.String(255), nullable=False, server_default=""))
    op.create_table(
        "student_subjects",
        sa.Column("user_id", UUID, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("subject_id", UUID, sa.ForeignKey("subjects.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
    )
    op.create_table(
        "focus_sessions",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("subject_id", UUID, sa.ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("title", sa.String(200), nullable=False, server_default=""),
        sa.Column("note", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_by", UUID, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("ended_at", sa.DateTime(), nullable=True),
    )
    op.create_table(
        "focus_session_tasks",
        sa.Column("session_id", UUID, sa.ForeignKey("focus_sessions.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("task_id", UUID, sa.ForeignKey("tasks.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
    )
    op.create_table(
        "focus_participants",
        sa.Column("session_id", UUID, sa.ForeignKey("focus_sessions.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("user_id", UUID, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("joined_at", sa.DateTime(), nullable=True),
        sa.Column("via", UUID, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),   # added by a teammate
    )
    op.add_column("task_solutions", sa.Column("session_id", UUID, sa.ForeignKey("focus_sessions.id", ondelete="SET NULL"), nullable=True))
    op.add_column("task_solutions", sa.Column("shared_from", UUID, sa.ForeignKey("task_solutions.id", ondelete="SET NULL"), nullable=True))
    op.add_column("task_solutions", sa.Column("group_names", postgresql.JSONB(), nullable=False, server_default="[]"))


def downgrade():
    op.drop_column("task_solutions", "group_names")
    op.drop_column("task_solutions", "shared_from")
    op.drop_column("task_solutions", "session_id")
    op.drop_table("focus_participants")
    op.drop_table("focus_session_tasks")
    op.drop_table("focus_sessions")
    op.drop_table("student_subjects")
    op.drop_column("users", "recovery_answer_hash")
    op.drop_column("users", "recovery_question")
