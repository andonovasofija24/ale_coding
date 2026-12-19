import hashlib
import hmac
import unicodedata
from datetime import datetime, timedelta

from jose import jwt
from passlib.context import CryptContext

from app.config import settings

# pbkdf2_sha256 has no password length limit (unlike bcrypt's 72-byte cap)
pwd_context = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")


# What phones and messaging apps do to a password on its way: "smart" dashes and quotes (iOS / macOS Smart
# Punctuation, autocorrect), a non-breaking space, a space before or after when it is copied or pasted. The same
# password typed on a laptop must still work, so both sides of the comparison are brought to one form.
_SMART = str.maketrans({"\u2018": "'", "\u2019": "'", "\u201a": "'", "\u201b": "'", "\u2032": "'",
                        "\u201c": '"', "\u201d": '"', "\u201e": '"', "\u2033": '"',
                        "\u2010": "-", "\u2011": "-", "\u2012": "-", "\u2013": "-", "\u2014": "-", "\u2212": "-",
                        "\u00a0": " ", "\u202f": " ", "\u2007": " "})


def normalize_password(password: str) -> str:
    return unicodedata.normalize("NFKC", password or "").translate(_SMART).strip()


def hash_password(password: str) -> str:
    return pwd_context.hash(normalize_password(password))


def verify_password(plain: str, hashed: str) -> bool:
    norm = normalize_password(plain)
    if pwd_context.verify(norm, hashed):
        return True
    # passwords saved before this normalization: exactly as they were typed
    return norm != plain and pwd_context.verify(plain, hashed)


def create_access_token(data: dict) -> str:
    payload = data.copy()
    now = datetime.utcnow()
    payload["exp"] = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload["iat"] = int(now.timestamp())
    payload["ms"] = int(now.timestamp() * 1000)   # tokens older than a password change stop working (deps.py)
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_token(token: str) -> dict:
    return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])


def avatar_url(user_id, version: int | None) -> str | None:
    """Signed link to a profile picture. <img> tags can't send the login token, so the link itself carries a
    signature: only people who were shown the link (people who may see that profile) can load the picture."""
    if not version:
        return None
    return f"/users/{user_id}/avatar?v={version}&s={avatar_signature(user_id, version)}"


def avatar_signature(user_id, version: int) -> str:
    msg = f"avatar:{user_id}:{version}".encode()
    return hmac.new(settings.SECRET_KEY.encode(), msg, hashlib.sha256).hexdigest()[:24]
