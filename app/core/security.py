import hashlib
from dataclasses import dataclass
from datetime import timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

from app.core.clock import utcnow
from app.core.config import settings

_ph = PasswordHasher()
ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    try:
        return _ph.verify(hashed, password)
    except VerifyMismatchError:
        return False


@dataclass(frozen=True)
class AccessClaims:
    user_id: int
    sid: str  # sesión a la que pertenece el token (ver services.sessions)


def create_access_token(user_id: int, sid: str) -> str:
    exp = utcnow() + timedelta(minutes=settings.access_token_expire_minutes)
    return jwt.encode({"sub": str(user_id), "sid": sid, "exp": exp}, settings.secret_key, ALGORITHM)


def decode_token(token: str) -> AccessClaims | None:
    """Comprueba firma y caducidad. Si la sesión sigue abierta lo decide services.sessions."""
    try:
        payload = jwt.decode(
            token,
            settings.secret_key,
            algorithms=[ALGORITHM],
            options={"require": ["sub", "sid", "exp"]},
        )
        return AccessClaims(user_id=int(payload["sub"]), sid=str(payload["sid"]))
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


def pseudonym(user_id: int, post_id: int) -> str:
    """Seudónimo estable por usuario dentro de un mismo hilo (no reversible a simple vista)."""
    digest = hashlib.sha256(f"{settings.secret_key}:{user_id}:{post_id}".encode()).hexdigest()
    return f"Anon-{digest[:6]}"
