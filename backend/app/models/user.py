import uuid
from datetime import datetime
from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, LargeBinary, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.dialects.postgresql import JSONB, UUID

from app.database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    # Platform role. Professors (and admins) create courses; assistants and professors also author tasks.
    role: Mapped[str] = mapped_column(Enum("student", "admin", "assistant", "professor", "teacher", name="user_role"), default="student")
    auth_provider: Mapped[str] = mapped_column(String(20), default="password")  # "password" | "microsoft"
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    # Profile picture: bumped on every upload (part of the image URL, so browsers never show an old one). None = no picture.
    avatar_version: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Who they are (asked at sign-up) and whether it is confirmed (core/verification.py):
    #   category: finki_staff | finki_student | external_student | learner | admin
    #   verification: verified | pending (a document waits for the admin) | rejected | unverified
    category: Mapped[str] = mapped_column(String(20), nullable=False, default="learner", server_default="learner")
    staff_position: Mapped[str] = mapped_column(String(20), nullable=False, default="", server_default="")  # professor | assistant | lab
    institution: Mapped[str] = mapped_column(String(200), nullable=False, default="", server_default="")  # another faculty / academy
    verification: Mapped[str] = mapped_column(String(12), nullable=False, default="unverified", server_default="verified")
    # A secret word for a forgotten password: which kind of word it is (hobby, pet, book…; core/recovery.py), and the
    # word itself hashed like a password. "" = not set (then the welcome page asks for it).
    recovery_question: Mapped[str] = mapped_column(String(40), nullable=False, default="", server_default="")
    recovery_answer_hash: Mapped[str] = mapped_column(String(255), nullable=False, default="", server_default="")
    # sign-in tokens issued before this moment no longer work (set when the password changes)
    tokens_valid_after: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    # the address is confirmed with a link sent to it (only while the platform sends e-mail: services/mailer.py)
    email_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")


class AuthCode(Base):
    """A one-time link sent by e-mail (confirming the address, a forgotten password). Only its hash is kept; it expires
    and can be used once (core/codes.py)."""
    __tablename__ = "auth_codes"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    purpose: Mapped[str] = mapped_column(String(24), nullable=False)   # verify_email | reset_link
    secret_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    target: Mapped[str] = mapped_column(String(255), default="")      # the e-mail it was sent to
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class VerificationRequest(Base):
    """A document someone uploaded to prove who they are (an index, a staff or academy document). The AI reads it and
    compares it with what they typed; the admin decides. The picture is deleted as soon as the admin decides."""
    __tablename__ = "verification_requests"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    kind: Mapped[str] = mapped_column(String(20), nullable=False)       # finki_index | staff_doc | other_index | academy_doc
    claimed: Mapped[dict] = mapped_column(JSONB, default=dict)          # what they typed: name, index number, programme…
    document: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    document_type: Mapped[str] = mapped_column(String(40), default="")
    ai_check: Mapped[dict] = mapped_column(JSONB, default=dict)         # services/document_check.py
    status: Mapped[str] = mapped_column(String(12), default="pending")  # pending | approved | rejected
    reason: Mapped[str] = mapped_column(Text, default="")               # why it was rejected (sent to the person)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    decided_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

class UserProfile(Base):
    """The few things a person tells about themself, asked at sign-up: a picture, and a student's year of study or a
    teacher's title. (Data minimisation: nothing else.)"""
    __tablename__ = "user_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    avatar: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    avatar_type: Mapped[str] = mapped_column(String(30), default="")
    title: Mapped[str] = mapped_column(String(120), default="")           # a teacher's title, e.g. "доцент"
    bio: Mapped[str] = mapped_column(Text, default="")
    study_year: Mapped[int | None] = mapped_column(Integer, nullable=True)  # a student's year of study (1–4)
    show_email: Mapped[bool] = mapped_column(Boolean, default=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class UserAIKey(Base):
    """A person's own AI provider and key ("bring your own key" for one user). Their AI help (tutor, hints,
    visualizations…) then runs on it instead of the platform's key. The key is encrypted like the platform key."""
    __tablename__ = "user_ai_keys"

    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    model: Mapped[str] = mapped_column(String(120), default="")
    base_url: Mapped[str] = mapped_column(String(500), default="")
    api_key_encrypted: Mapped[str] = mapped_column(Text, nullable=False)
    key_hint: Mapped[str] = mapped_column(String(40), default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
