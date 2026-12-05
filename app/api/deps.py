"""Dependencias de FastAPI: sesión de base de datos y usuario autenticado."""
from collections.abc import Iterator

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models import User, UserSession
from app.services import sessions

oauth2 = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/token", auto_error=False)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_session_optional(
    token: str | None = Depends(oauth2), db: Session = Depends(get_db)
) -> tuple[User, UserSession] | None:
    return sessions.resolve(db, token) if token else None


def get_current_user_optional(
    found: tuple[User, UserSession] | None = Depends(get_session_optional),
) -> User | None:
    return found[0] if found else None


def _login_required() -> HTTPException:
    return HTTPException(
        status.HTTP_401_UNAUTHORIZED,
        "Debes iniciar sesión",
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(user: User | None = Depends(get_current_user_optional)) -> User:
    if user is None:
        raise _login_required()
    return user


def get_current_session(
    found: tuple[User, UserSession] | None = Depends(get_session_optional),
) -> tuple[User, UserSession]:
    if found is None:
        raise _login_required()
    return found
