"""Dependencias de FastAPI: sesión de base de datos y usuario autenticado."""
from collections.abc import Iterator

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.security import decode_token
from app.models import User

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
    user_id = decode_token(token)
    return db.get(User, user_id) if user_id else None


def get_current_user(user: User | None = Depends(get_current_user_optional)) -> User:
    if user is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Debes iniciar sesión",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user
