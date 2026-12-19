"""Where a task in the bank came from, and which older tasks it replaced.

tasks.origin: "created" (written in the form / AI studio) or "imported" (from a Moodle CodeRunner export); the
built-in tasks (no author) are shown as built-in. tasks.replaced: the duplicates that were deleted when this task
was added in their place — [{"title", "created_at", "origin"}] — so the bank shows that the first one was replaced.

Revision ID: 20261217_taskorigin
Revises: 20261215_twoparts
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "20261217_taskorigin"
down_revision = "20261215_twoparts"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("tasks", sa.Column("origin", sa.String(10), nullable=False, server_default="created"))
    op.add_column("tasks", sa.Column("replaced", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")))


def downgrade():
    op.drop_column("tasks", "replaced")
    op.drop_column("tasks", "origin")
