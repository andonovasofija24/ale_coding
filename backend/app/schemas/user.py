import uuid
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, EmailStr, Field, computed_field

from app.core.security import avatar_url as _avatar_url


class UserRegister(BaseModel):
    email: EmailStr
    password: str
    name: str
    # asked at sign-up (the e-mail says which): a student's year of study, a teacher's title
    study_year: Optional[int] = Field(None, ge=1, le=6)
    title: str = Field("", max_length=120)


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

    model_config = {"from_attributes": True}

    @computed_field
    @property
    def avatar_url(self) -> Optional[str]:
        return _avatar_url(self.id, self.avatar_version)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
