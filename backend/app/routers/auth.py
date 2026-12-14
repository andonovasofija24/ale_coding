from fastapi.concurrency import run_in_threadpool
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.models.user import User, UserProfile
from app.schemas.user import UserRegister, UserLogin, TokenResponse, UserOut
from app.core import accounts
from app.core import passwords
from app.core.security import hash_password, verify_password, create_access_token
from app.core.deps import get_current_user

from app.services import observability


def _mask(email: str) -> str:
    """An unknown e-mail in the logs, without giving it away: a***@finki.ukim.mk."""
    name, _, domain = (email or "").partition("@")
    return (name[:1] + "***@" + domain) if domain else "***"


router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(data: UserRegister, db: AsyncSession = Depends(get_db)):
    existing = await db.execute(select(User).where(User.email == data.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")

    kind = accounts.account_for_email(data.email)
    if kind is None:   # only the faculty's e-mails: students.finki.ukim.mk → student, finki.ukim.mk → teacher
        await observability.activity("register", ok=False, email=_mask(data.email), reason="domain")
        raise HTTPException(status_code=403, detail="auth.emailDomain")
    if not data.name.strip():
        raise HTTPException(status_code=422, detail="auth.nameRequired")
    if passwords.problems(data.password, data.email, data.name):   # every new account gets a strong password
        raise HTTPException(status_code=422, detail="auth.weakPassword")
    user = User(
        email=data.email,
        password_hash=await run_in_threadpool(hash_password, data.password),
        name=data.name.strip(),
        role=kind,
    )
    db.add(user)
    await db.flush()
    # the basics asked at sign-up (the picture is uploaded right after, with the new token)
    db.add(UserProfile(user_id=user.id, study_year=data.study_year if kind == "student" else None,
                       title=data.title.strip() if kind == "teacher" else ""))
    await db.commit()
    await db.refresh(user)
    observability.set_context(user_id=user.id)
    await observability.activity("register", account=kind)

    token = create_access_token({"sub": str(user.id)})
    return TokenResponse(access_token=token, user=await accounts.user_out(db, user))


@router.post("/login", response_model=TokenResponse)
async def login(data: UserLogin, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == data.email))
    user = result.scalar_one_or_none()
    if user and user.auth_provider != "password":
        raise HTTPException(status_code=401, detail="Use Microsoft sign-in")
    if not user or not await run_in_threadpool(verify_password, data.password, user.password_hash):
        if user:
            observability.set_context(user_id=user.id)
        await observability.activity("login", ok=False, error="Invalid credentials",
                                     email=None if user else _mask(data.email))
        raise HTTPException(status_code=401, detail="Invalid credentials")
    observability.set_context(user_id=user.id)
    await observability.activity("login", method="password")

    token = create_access_token({"sub": str(user.id)})
    return TokenResponse(access_token=token, user=await accounts.user_out(db, user))


@router.get("/me", response_model=UserOut)
async def me(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await accounts.user_out(db, current_user)
