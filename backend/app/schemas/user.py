import uuid
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, EmailStr, Field, computed_field

from app.core.security import avatar_url as _avatar_url


class IndexData(BaseModel):
    """What is written in an index (when FINKI membership is proved with it). The ЕМБГ is only compared with the
    picture and never stored."""
    index_no: str = Field("", max_length=30)
    embg: str = Field("", max_length=20)
    parent_name: str = Field("", max_length=120)
    birth_date: str = Field("", max_length=10)      # YYYY-MM-DD
    birth_place: str = Field("", max_length=120)
    citizenship: str = Field("", max_length=80)
    program: str = Field("", max_length=160)
    enrolled: str = Field("", max_length=10)        # YYYY-MM-DD
    course: str = Field("", max_length=160)         # an academy's course


class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(max_length=200)
    name: str = Field(max_length=255)
    affiliation: str = Field(pattern="^(finki|other|self)$")
    role: str = Field(pattern="^(student|professor|assistant|lab|academy|learner)$")
    institution: str = Field("", max_length=200)          # another faculty / an academy
    index: Optional[IndexData] = None                      # with a document: what is written on it
    captcha: str = Field("", max_length=4000)
    # the secret word for a forgotten password (core/recovery.py)
    recovery_question: str = Field("", max_length=40)
    recovery_answer: str = Field("", max_length=200)
    # asked at sign-up: a FINKI student's year of study and subjects, a teacher's title
    study_year: Optional[int] = Field(None, ge=1, le=6)
    title: str = Field("", max_length=120)
    subject_ids: list[uuid.UUID] = Field(default_factory=list, max_length=100)


class EmailTokenIn(BaseModel):
    token: str = Field(max_length=200)


class ForgotIn(BaseModel):
    email: EmailStr


class ResetLinkIn(BaseModel):
    token: str = Field(max_length=200)
    new_password: str = Field(max_length=200)


class RecoveryQuestionIn(BaseModel):
    email: EmailStr


class RecoveryResetIn(BaseModel):
    email: EmailStr
    answer: str = Field(max_length=200)
    new_password: str = Field(max_length=200)


class RecoverySetIn(BaseModel):
    question: str = Field(max_length=40)
    answer: str = Field(max_length=200)
    current_password: str = Field("", max_length=200)   # changing an existing word: the password confirms it is them


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: uuid.UUID
    email: str
    name: str
    role: str
    auth_provider: str = "password"
    created_at: datetime
    avatar_version: Optional[int] = None
    # the basics asked at sign-up are filled in (picture; year of study / title) — else the app asks for them first
    profile_complete: bool = True
    study_year: Optional[int] = None   # students
    title: str = ""                    # teachers
    subjects_chosen: bool = True       # a FINKI student chose the subjects they take part in
    # who they are, and what is confirmed (core/verification.py)
    category: str = "learner"          # finki_staff | finki_student | external_student | learner | admin
    staff_position: str = ""           # professor | assistant | lab
    institution: str = ""
    verification: str = "verified"     # verified | pending | rejected | unverified
    recovery_set: bool = True          # the secret word for a forgotten password is set
    email_pending: bool = False        # the address still waits for the link from the confirmation e-mail
    verification_reason: str = ""      # why the last document was rejected
    document_pending: bool = False

    model_config = {"from_attributes": True}

    @computed_field
    @property
    def avatar_url(self) -> Optional[str]:
        return _avatar_url(self.id, self.avatar_version)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
    mail_failed: bool = False          # the confirmation e-mail could not be sent (the account can ask again)
