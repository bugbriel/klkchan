"""Dependencias de FastAPI: sesión de base de datos y usuario autenticado."""
from collections.abc import Iterator

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.security import access_payload
from app.core.clock import utcnow
from app.models import User, AuthSession

oauth2 = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/token", auto_error=False)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_user_optional(
    token: str | None = Depends(oauth2), db: Session = Depends(get_db)
) -> User | None:
    if not token:
        return None
    payload = access_payload(token)
    session = db.get(AuthSession, payload["sid"]) if payload and payload.get("sid") else None
    if not session or session.expires_at <= utcnow().timestamp() or str(session.user_id) != payload["sub"]:
        raise HTTPException(401, "Sesión expirada o revocada", headers={"WWW-Authenticate": "Bearer"})
    user = db.get(User, session.user_id)
    if user is None or user.suspended_at is not None:
        raise HTTPException(401, "Sesión expirada o revocada", headers={"WWW-Authenticate": "Bearer"})
    return user


def get_current_user(user: User | None = Depends(get_current_user_optional)) -> User:
    if user is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Debes iniciar sesión",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user
