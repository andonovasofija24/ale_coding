"""Sign-up for everyone, with verification; a forgotten password by e-mail or SMS (the secret word is gone).

- users: category (finki_staff | finki_student | external_student | learner | admin), staff_position, institution,
  verification, email_verified, institutional_email(+_verified), phone(+_verified), tokens_valid_after.
  Existing accounts were made with a faculty e-mail (or by the admin): they are verified, their category comes from
  their role.
- auth_codes: one-time links / SMS codes (only their hash).
- verification_requests: an uploaded document and the AI's reading of it, until the admin decides.
- users.recovery_question / recovery_answer_hash are dropped.

Revision ID: 20261221_verification
Revises: 20261220_mis_flutter
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "20261221_verification"
down_revision = "20261220_mis_flutter"
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)


def upgrade():
    op.add_column("users", sa.Column("category", sa.String(20), nullable=False, server_default="learner"))
    op.add_column("users", sa.Column("staff_position", sa.String(20), nullable=False, server_default=""))
    op.add_column("users", sa.Column("institution", sa.String(200), nullable=False, server_default=""))
    op.add_column("users", sa.Column("verification", sa.String(12), nullable=False, server_default="verified"))
    op.add_column("users", sa.Column("email_verified", sa.Boolean(), nullable=False, server_default=sa.true()))
    op.add_column("users", sa.Column("institutional_email", sa.String(255), nullable=False, server_default=""))
    op.add_column("users", sa.Column("institutional_verified", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("users", sa.Column("phone", sa.String(20), nullable=False, server_default=""))
    op.add_column("users", sa.Column("phone_verified", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("users", sa.Column("tokens_valid_after", sa.DateTime(), nullable=True))
    op.execute("UPDATE users SET category = CASE WHEN role = 'admin' THEN 'admin' "
               "WHEN role IN ('teacher', 'professor', 'assistant') THEN 'finki_staff' ELSE 'finki_student' END")
    op.drop_column("users", "recovery_question")
    op.drop_column("users", "recovery_answer_hash")

    op.create_table(
        "auth_codes",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("user_id", UUID, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("purpose", sa.String(24), nullable=False),
        sa.Column("secret_hash", sa.String(64), nullable=False, index=True),
        sa.Column("target", sa.String(255), nullable=False, server_default=""),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("expires_at", sa.DateTime(), nullable=False),
        sa.Column("used_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )
    op.create_table(
        "verification_requests",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("user_id", UUID, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("claimed", postgresql.JSONB(), nullable=False, server_default="{}"),
        sa.Column("document", sa.LargeBinary(), nullable=True),
        sa.Column("document_type", sa.String(40), nullable=False, server_default=""),
        sa.Column("ai_check", postgresql.JSONB(), nullable=False, server_default="{}"),
        sa.Column("status", sa.String(12), nullable=False, server_default="pending"),
        sa.Column("reason", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("decided_at", sa.DateTime(), nullable=True),
        sa.Column("decided_by", UUID, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
    )


def downgrade():
    op.drop_table("verification_requests")
    op.drop_table("auth_codes")
    op.add_column("users", sa.Column("recovery_question", sa.String(40), nullable=False, server_default=""))
    op.add_column("users", sa.Column("recovery_answer_hash", sa.String(255), nullable=False, server_default=""))
    for c in ("tokens_valid_after", "phone_verified", "phone", "institutional_verified", "institutional_email",
              "email_verified", "verification", "institution", "staff_position", "category"):
        op.drop_column("users", c)
