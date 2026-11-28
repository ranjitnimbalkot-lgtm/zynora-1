"""Password hashing, token handling and input sanitisation."""
from __future__ import annotations

import hashlib
import hmac
import re
import secrets
import unicodedata
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import HTTPException, status

from .config import settings

PBKDF2_ROUNDS = 310_000
USERNAME_RE = re.compile(r"^[a-zA-Z0-9_]{3,30}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")
HASHTAG_RE = re.compile(r"(?<![\w])#([A-Za-z0-9_\u0900-\u097F]{2,40})")


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ROUNDS)
    return f"pbkdf2_sha256${PBKDF2_ROUNDS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algorithm, rounds, salt_hex, digest_hex = stored.split("$")
        if algorithm != "pbkdf2_sha256":
            return False
        candidate = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), int(rounds)
        )
        return hmac.compare_digest(candidate.hex(), digest_hex)
    except (ValueError, TypeError):
        return False


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def make_access_token(user_id: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_minutes)
    return jwt.encode(
        {"sub": str(user_id), "type": "access", "exp": expire, "iat": datetime.now(timezone.utc)},
        settings.secret_key,
        algorithm="HS256",
    )


def decode_access_token(token: str) -> int:
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=["HS256"])
        if payload.get("type") != "access":
            raise ValueError("wrong token type")
        return int(payload["sub"])
    except (jwt.PyJWTError, ValueError, KeyError) as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session") from exc


def new_opaque_token() -> str:
    return secrets.token_urlsafe(48)


def validate_username(value: str) -> str:
    value = value.strip().lstrip("@")
    if not USERNAME_RE.match(value):
        raise HTTPException(422, "Username must be 3-30 letters, numbers or underscores")
    return value


def validate_email(value: str) -> str:
    value = value.strip().lower()
    if not EMAIL_RE.match(value) or len(value) > 320:
        raise HTTPException(422, "Enter a valid email address")
    return value


def validate_password(value: str) -> str:
    if len(value) < 8 or len(value) > 128:
        raise HTTPException(422, "Password must be between 8 and 128 characters")
    return value


def clean_text(value: str | None, max_length: int = 5000) -> str:
    """Normalise unicode, remove control characters and HTML-escape user text."""
    if not value:
        return ""
    text = unicodedata.normalize("NFC", value)
    text = "".join(ch for ch in text if ch in "\n\t" or unicodedata.category(ch)[0] != "C")
    # Strip markup rather than storing it: clients render text as text, never as HTML.
    text = re.sub(r"<[^>]{0,500}>", "", text)
    return text.strip()[:max_length]


def hashtags(text: str) -> list[str]:
    return list(dict.fromkeys(tag.lower() for tag in HASHTAG_RE.findall(text)))
