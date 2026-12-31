from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import BadRequest, Conflict, Forbidden, NotFound, Unauthorized
from app.core.security import hash_password, verify_password
from app.models import User
from app.schemas.user import UserCreate, UserUpdate
from app.services import accounts, image_cleanup, site_settings, uploads


def get_by_username(db: Session, username: str) -> User:
    user = db.scalar(select(User).where(func.lower(User.username) == username.lower()))
    if not user or user.deleted_at is not None:
        raise NotFound("Usuario no encontrado")
    return user


def register(db: Session, data: UserCreate) -> User:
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
    if exists or accounts.was_used(db, data.username):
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
    site_settings.ensure_can_write(db, user)
    changes = {k: (v.strip() or None) if v else None for k, v in data.model_dump(exclude_unset=True).items()}
    avatar = changes.get("avatar_url")
    # Solo imágenes subidas aquí: una dirección externa permitiría rastrear a quien mira el perfil.
    if avatar and avatar != user.avatar_url and not uploads.is_own_upload(avatar):
        raise BadRequest("La foto debe subirse desde KLKChan")
    old = user.avatar_url
    for field, value in changes.items():
        setattr(user, field, value)
    db.commit()
    if old and old != user.avatar_url and image_cleanup.unused(db, old):
        uploads.delete_image(old)
    return user
