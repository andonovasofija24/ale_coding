"""The teacher's instructions for the visualizations of a task (what they should show and stress).

Revision ID: 20261205_viznote
Revises: 20261204_codeonly
"""
import sqlalchemy as sa
from alembic import op

revision = "20261205_viznote"
down_revision = "20261204_codeonly"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("tasks", sa.Column("viz_note", sa.Text(), nullable=False, server_default=""))


def downgrade():
    op.drop_column("tasks", "viz_note")
