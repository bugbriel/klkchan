"""Sesiones de inicio: login, renovación con rotación, cierre y cambio de contraseña.

Cada login crea una fila en `sessions`. El token de acceso (corto) lleva su `sid`; el de
renovación (`<sid>.<secreto>`) solo vale una vez: al usarlo se emite otro. Si llega uno ya usado,
alguien pudo copiarlo, así que se cierra esa sesión entera."""
import hashlib
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, update
from sqlalchemy.orm import Session

from app.core.clock import utcnow
from app.core.config import settings
from app.core.errors import BadRequest, Unauthorized
from app.core.security import create_access_token, decode_token, hash_password, verify_password
from app.models import User, UserSession


@dataclass(frozen=True)
class Tokens:
    access_token: str
    refresh_token: str
    expires_in: int  # segundos de vida del token de acceso


def _hash(secret: str) -> str:
    return hashlib.sha256(secret.encode()).hexdigest()


def _aware(dt: datetime) -> datetime:
    # SQLite devuelve fechas sin zona aunque se guarden en UTC.
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _active(s: UserSession | None) -> bool:
    return s is not None and s.revoked_at is None and _aware(s.expires_at) > utcnow()


def _issue(s: UserSession, secret: str) -> Tokens:
    return Tokens(
        access_token=create_access_token(s.user_id, s.id),
        refresh_token=f"{s.id}.{secret}",
        expires_in=settings.access_token_expire_minutes * 60,
    )


def start(db: Session, user: User) -> Tokens:
    now = utcnow()
    # Limpieza: las sesiones caducadas de este usuario ya no sirven para nada.
    db.execute(delete(UserSession).where(UserSession.user_id == user.id, UserSession.expires_at < now))
    secret = secrets.token_urlsafe(32)
    s = UserSession(
        id=secrets.token_hex(16),
        user_id=user.id,
        refresh_hash=_hash(secret),
        expires_at=now + timedelta(days=settings.refresh_token_expire_days),
    )
    db.add(s)
    db.commit()
    return _issue(s, secret)


def resolve(db: Session, access_token: str) -> tuple[User, UserSession] | None:
    """Usuario y sesión del token, o None si es inválido, caducó o su sesión se cerró."""
    claims = decode_token(access_token)
    if claims is None:
        return None
    s = db.get(UserSession, claims.sid)
    if not _active(s) or s.user_id != claims.user_id:
        return None
    user = db.get(User, s.user_id)
    return (user, s) if user else None


def refresh(db: Session, refresh_token: str) -> Tokens:
    sid, _, secret = refresh_token.partition(".")
    s = db.get(UserSession, sid) if sid and secret else None
    if not _active(s):
        raise Unauthorized("La sesión caducó o se cerró; inicia sesión de nuevo")
    new_secret = secrets.token_urlsafe(32)
    # Rotación atómica: solo gana quien presente el secreto vigente.
    rotated = db.execute(
        update(UserSession)
        .where(
            UserSession.id == sid,
            UserSession.refresh_hash == _hash(secret),
            UserSession.revoked_at.is_(None),
        )
        .values(refresh_hash=_hash(new_secret), last_used_at=utcnow())
    ).rowcount
    if rotated != 1:
        db.execute(update(UserSession).where(UserSession.id == sid).values(revoked_at=utcnow()))
        db.commit()
        raise Unauthorized("Sesión cerrada por seguridad; inicia sesión de nuevo")
    db.commit()
    return _issue(s, new_secret)


def revoke(db: Session, s: UserSession) -> None:
    s.revoked_at = utcnow()
    db.commit()


def change_password(db: Session, user: User, current: UserSession, old: str, new: str) -> None:
    """Cambia la contraseña y cierra las demás sesiones; la actual sigue abierta."""
    if not verify_password(old, user.password_hash):
        raise BadRequest("La contraseña actual no es correcta")
    if old == new:
        raise BadRequest("La nueva contraseña debe ser distinta")
    user.password_hash = hash_password(new)
    db.execute(
        update(UserSession)
        .where(
            UserSession.user_id == user.id,
            UserSession.id != current.id,
            UserSession.revoked_at.is_(None),
        )
        .values(revoked_at=utcnow())
    )
    db.commit()
