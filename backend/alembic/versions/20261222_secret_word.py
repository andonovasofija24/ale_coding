"""The platform sends no e-mail or SMS: the secret word for a forgotten password is back.

- users.recovery_question / recovery_answer_hash again (accounts without a word are asked once, on the welcome page).
- The confirmation links and SMS codes are gone: users.email_verified, institutional_email(+_verified),
  phone(+_verified) and the table auth_codes are dropped. Kept: category, verification, documents
  (verification_requests) and tokens_valid_after (a new password signs out the other sessions).

Revision ID: 20261222_secret_word
Revises: 20261221_verification
"""
import sqlalchemy as sa
from alembic import op

revision = "20261222_secret_word"
down_revision = "20261221_verification"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("recovery_question", sa.String(40), nullable=False, server_default=""))
    op.add_column("users", sa.Column("recovery_answer_hash", sa.String(255), nullable=False, server_default=""))
    # accounts that waited only for a confirmation e-mail: a faculty e-mail counts as FINKI again, learners are fine
    op.execute("UPDATE users SET verification = 'verified' WHERE verification = 'unverified' AND ("
               "category = 'learner' AND institution = '' OR "
               "email ILIKE '%@students.finki.ukim.mk' AND category = 'finki_student' OR "
               "email ILIKE '%@finki.ukim.mk' AND category = 'finki_staff')")
    op.execute("UPDATE users SET role = 'teacher' WHERE role = 'student' AND category = 'finki_staff' "
               "AND verification = 'verified'")
    op.drop_table("auth_codes")
    for c in ("email_verified", "institutional_email", "institutional_verified", "phone", "phone_verified"):
        op.drop_column("users", c)


def downgrade():
    op.add_column("users", sa.Column("email_verified", sa.Boolean(), nullable=False, server_default=sa.true()))
    op.add_column("users", sa.Column("institutional_email", sa.String(255), nullable=False, server_default=""))
    op.add_column("users", sa.Column("institutional_verified", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("users", sa.Column("phone", sa.String(20), nullable=False, server_default=""))
    op.add_column("users", sa.Column("phone_verified", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_table(
        "auth_codes",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", sa.dialects.postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("purpose", sa.String(24), nullable=False),
        sa.Column("secret_hash", sa.String(64), nullable=False),
        sa.Column("target", sa.String(255), nullable=False, server_default=""),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("expires_at", sa.DateTime(), nullable=False),
        sa.Column("used_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )
    op.drop_column("users", "recovery_answer_hash")
    op.drop_column("users", "recovery_question")
