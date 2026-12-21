from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import Conflict, Forbidden, NotFound, Unauthorized
from app.core.security import hash_password, verify_password
from app.models import User
from app.schemas.user import UserCreate, UserUpdate


def get_by_username(db: Session, username: str) -> User:
    user = db.scalar(select(User).where(func.lower(User.username) == username.lower()))
    if not user:
        raise NotFound("Usuario no encontrado")
    return user


def register(db: Session, data: UserCreate) -> User:
    from app.services import site_settings

    if not site_settings.get(db).registrations_open:
        raise Forbidden("El registro está cerrado por ahora")
    exists = db.scalar(
        select(User).where(
            or_(
                func.lower(User.username) == data.username.lower(),
                func.lower(User.email) == data.email.lower(),
            )
        )
    )
    if exists:
        raise Conflict("Usuario o correo ya registrado")
    user = User(
        username=data.username,
        email=data.email.lower(),
        password_hash=hash_password(data.password),
    )
    db.add(user)
    db.commit()
    return user


def authenticate(db: Session, identifier: str, password: str) -> User:
    """Acepta usuario o correo. El mensaje no revela cuál de los dos falló."""
    ident = identifier.lower()
    user = db.scalar(
        select(User).where(or_(func.lower(User.username) == ident, func.lower(User.email) == ident))
    )
    if not user or not verify_password(password, user.password_hash):
        raise Unauthorized("Credenciales incorrectas")
    if user.suspended_at is not None:
        # Solo se revela tras acertar la contraseña, para no filtrar qué cuentas existen.
        raise Forbidden("Tu cuenta está suspendida" + (f": {user.suspended_reason}" if user.suspended_reason else ""))
    return user


def update_profile(db: Session, user: User, data: UserUpdate) -> User:
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(user, field, value)
    db.commit()
    return user
