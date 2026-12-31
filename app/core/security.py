import hashlib
from datetime import timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

from app.core.clock import utcnow
from app.core.config import settings

_ph = PasswordHasher()
ALGORITHM = "HS256"
# Cuentas creadas con Google o Facebook: no tienen contraseña y ninguna coincide.
NO_PASSWORD = "!"


def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    try:
        return _ph.verify(hashed, password)
    except (VerifyMismatchError, InvalidHashError):
        return False


def create_access_token(user_id: int, session_id: str | None = None) -> str:
    exp = utcnow() + timedelta(minutes=settings.access_token_expire_minutes)
    return jwt.encode({"sub": str(user_id), "exp": exp, "sid": session_id, "purpose": "access"}, settings.secret_key, ALGORITHM)


def access_payload(token: str) -> dict | None:
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM], options={"require": ["sub", "exp", "purpose"]})
        if payload["purpose"] != "access":
            return None
        return payload
    except (jwt.PyJWTError, ValueError, TypeError):
        return None


def decode_token(token: str) -> int | None:
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
        return int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


def pseudonym(user_id: int, post_id: int) -> str:
    """Seudónimo estable por usuario dentro de un mismo hilo (no reversible a simple vista)."""
    digest = hashlib.sha256(f"{settings.secret_key}:{user_id}:{post_id}".encode()).hexdigest()
    return f"Anon-{digest[:6]}"
