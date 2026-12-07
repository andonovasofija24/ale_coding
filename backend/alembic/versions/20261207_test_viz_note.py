"""The teacher's instructions for one example's visualization (on top of the task's), e.g. a forgotten detail.

Revision ID: 20261207_testviznote
Revises: 20261205_viznote
"""
import sqlalchemy as sa
from alembic import op

revision = "20261207_testviznote"
down_revision = "20261205_viznote"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("test_cases", sa.Column("viz_note", sa.Text(), nullable=False, server_default=""))


def downgrade():
    op.drop_column("test_cases", "viz_note")
