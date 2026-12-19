"""E-mail again (when SMTP is configured): confirming the address at sign-up and a link for a forgotten password,
next to the secret word.

- users.email_verified (existing accounts: confirmed)
- auth_codes: the one-time links (only their hash)

Revision ID: 20261223_email_links
Revises: 20261222_secret_word
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import UUID

revision = "20261223_email_links"
down_revision = "20261222_secret_word"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("email_verified", sa.Boolean(), nullable=False, server_default=sa.true()))
    op.create_table(
        "auth_codes",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("purpose", sa.String(24), nullable=False),
        sa.Column("secret_hash", sa.String(64), nullable=False),
        sa.Column("target", sa.String(255), nullable=False, server_default=""),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("expires_at", sa.DateTime(), nullable=False),
        sa.Column("used_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_auth_codes_user_id", "auth_codes", ["user_id"])
    op.create_index("ix_auth_codes_secret_hash", "auth_codes", ["secret_hash"])


def downgrade():
    op.drop_index("ix_auth_codes_secret_hash", "auth_codes")
    op.drop_index("ix_auth_codes_user_id", "auth_codes")
    op.drop_table("auth_codes")
    op.drop_column("users", "email_verified")
