"""Students' solutions of tasks: a draft ("finish later") until confirmed as final; then scored automatically —
tests 60, similarity to the model solution 30, independence 10 (−0.5 for each use of the AI tutor) — and the
subject's teacher may change the points.

Revision ID: 20261218_submissions
Revises: 20261217_taskorigin
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "20261218_submissions"
down_revision = "20261217_taskorigin"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "task_solutions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("task_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.String(8), nullable=False, server_default="draft"),
        sa.Column("code", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=True),
        sa.Column("submitted_at", sa.DateTime(), nullable=True),
        sa.Column("passed", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("total", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("similarity", sa.Float(), nullable=False, server_default="0"),
        sa.Column("ai_uses", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("help", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("viz_views", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("steps_done", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("steps_total", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("auto_score", sa.Float(), nullable=False, server_default="0"),
        sa.Column("parts", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("score", sa.Float(), nullable=True),
        sa.Column("score_note", sa.Text(), nullable=False, server_default=""),
        sa.Column("scored_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("scored_at", sa.DateTime(), nullable=True),
        sa.Column("comparison", sa.Text(), nullable=False, server_default=""),
        sa.UniqueConstraint("user_id", "task_id", name="uq_solution_user_task"),
    )
    op.create_index("ix_task_solutions_task", "task_solutions", ["task_id"])


def downgrade():
    op.drop_index("ix_task_solutions_task", table_name="task_solutions")
    op.drop_table("task_solutions")
