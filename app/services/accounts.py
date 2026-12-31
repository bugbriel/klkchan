"""Eliminar la propia cuenta: se borran los datos personales y lo publicado queda sin nombre."""
import hashlib

from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from app.core.clock import utcnow
from app.core.errors import BadRequest
from app.core.security import NO_PASSWORD, verify_password
from app.models import (
    Membership, Message, Notification, OAuthIdentity, PostRead, SavedPost, User, UserBlock,
)
from app.services import audit, image_cleanup, sessions, uploads

DELETED_NAME = "Usuario eliminado"


def name_hash(username: str) -> str:
    return hashlib.sha256(username.lower().encode()).hexdigest()


def was_used(db: Session, username: str) -> bool:
    """¿Era el nombre de una cuenta eliminada?"""
    return db.scalar(select(User.id).where(User.former_username_hash == name_hash(username)).limit(1)) is not None


def delete_account(db: Session, user: User, username: str, password: str | None) -> None:
    if username.strip().lower() != user.username.lower():
        raise BadRequest("Escribe tu nombre de usuario para confirmar")
    if user.password_hash != NO_PASSWORD and not verify_password(password or "", user.password_hash):
        raise BadRequest("Contraseña actual incorrecta")
    if user.is_admin:
        raise BadRequest("Pide a otro administrador que te quite el rol antes de eliminar la cuenta")

    avatar = user.avatar_url
    sessions.revoke_all(db, user.id)
    for model, condition in (
        (OAuthIdentity, OAuthIdentity.user_id == user.id),
        (Membership, Membership.user_id == user.id),
        (SavedPost, SavedPost.user_id == user.id),
        (PostRead, PostRead.user_id == user.id),
        (Notification, Notification.user_id == user.id),
        (UserBlock, or_(UserBlock.blocker_id == user.id, UserBlock.blocked_id == user.id)),
        (Message, Message.sender_id == user.id),
    ):
        db.execute(delete(model).where(condition))
    user.former_username_hash = name_hash(user.username)
    # El guion no está permitido al registrarse: nadie puede tener ya este nombre.
    user.username = f"eliminado-{user.id}"
    user.email = f"eliminado-{user.id}@cuenta.invalid"
    user.password_hash = NO_PASSWORD
    user.display_name = DELETED_NAME
    user.bio = user.avatar_url = None
    user.is_verified = False
    user.deleted_at = utcnow()
    audit.record(db, user, "user.delete_self", "user", user.id, f"Cuenta #{user.id}")
    db.commit()
    if avatar and image_cleanup.unused(db, avatar):
        uploads.delete_image(avatar)
