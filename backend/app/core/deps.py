from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.core.security import decode_token
from app.models.user import User, UserAIKey
from app.services import ai_config, observability

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")
CONFIRMING_PATHS = ("/auth/", "/profile", "/users/")


async def get_current_user(request: Request, token: str = Depends(oauth2_scheme), db: AsyncSession = Depends(get_db)) -> User:
    credentials_exc = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Could not validate credentials")
    try:
        payload = decode_token(token)
        user_id: str = payload.get("sub")
        if user_id is None:
            raise credentials_exc
    except JWTError:
        raise credentials_exc

    row = (await db.execute(select(User, UserAIKey).outerjoin(UserAIKey, UserAIKey.user_id == User.id)
                            .where(User.id == user_id))).first()
    if row is None:
        raise credentials_exc
    user, own_key = row
    # a password change (or reset) signs out every older session
    if user.tokens_valid_after is not None and int(payload.get("ms") or 0) < int(user.tokens_valid_after.timestamp() * 1000):
        raise credentials_exc
    # Until the address is confirmed (the link in the e-mail) only the account itself, the profile basics and the
    # confirming work.
    if not user.email_verified and not request.url.path.startswith(CONFIRMING_PATHS):
        raise HTTPException(status_code=403, detail="auth.confirmFirst")
    observability.set_context(user_id=user.id)

    # their own AI key, if they saved one — unless they chose the platform's key for this request (X-AI-Key: platform;
    # a teacher picks it in the app when preparing tasks)
    mine = ai_config.personal_from_row(own_key)
    ai_config.use_personal(None if request.headers.get("x-ai-key", "").lower() == "platform" else mine)
    return user


async def get_current_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return current_user
