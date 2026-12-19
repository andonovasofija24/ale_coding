"""
One-time links sent by e-mail: confirming the address, setting a new password.

Only a keyed SHA-256 hash is stored (a database leak gives nothing usable); each link has a purpose, expires and works
once. Sending a new link of the same purpose cancels the older ones.
"""
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta

from sqlalchemy import select, update

from app.config import settings
from app.models.user import AuthCode

TTL = {"verify_email": timedelta(hours=48), "reset_link": timedelta(minutes=30)}


def _hash(secret: str) -> str:
    return hmac.new(settings.SECRET_KEY.encode(), secret.encode(), hashlib.sha256).hexdigest()


async def issue(db, user_id, purpose: str, target: str = "") -> str:
    """A new link token for this purpose (older unused ones stop working). Returned in clear text to be sent; never stored."""
    now = datetime.utcnow()
    await db.execute(update(AuthCode).where(AuthCode.user_id == user_id, AuthCode.purpose == purpose,
                                            AuthCode.used_at.is_(None)).values(used_at=now))
    secret = secrets.token_urlsafe(32)
    db.add(AuthCode(user_id=user_id, purpose=purpose, secret_hash=_hash(secret), target=target,
                    expires_at=now + TTL[purpose]))
    await db.flush()
    return secret


async def use_link(db, purpose: str, token: str):
    """The AuthCode of a valid link token (now used), or None."""
    if not token or len(token) > 200:
        return None
    row = (await db.execute(select(AuthCode).where(AuthCode.secret_hash == _hash(token), AuthCode.purpose == purpose)
                            .with_for_update())).scalar_one_or_none()
    if row is None or row.used_at is not None or row.expires_at < datetime.utcnow():
        return None
    row.used_at = datetime.utcnow()
    return row
