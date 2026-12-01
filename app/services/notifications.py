from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.errors import NotFound
from app.models import Notification, User


def notify(
    db: Session, recipient_id: int, actor_id: int, kind: str, post_id: int, comment_id: int
) -> None:
    """Crea un aviso (sin confirmar la transacción). No avisa de acciones sobre uno mismo."""
    if recipient_id != actor_id:
        db.add(
            Notification(user_id=recipient_id, kind=kind, post_id=post_id, comment_id=comment_id)
        )


def list_notifications(
    db: Session, user: User, unread_only: bool = False, limit: int = 30, offset: int = 0
) -> list[Notification]:
    stmt = select(Notification).where(Notification.user_id == user.id)
    if unread_only:
        stmt = stmt.where(Notification.read.is_(False))
    stmt = stmt.order_by(Notification.id.desc()).limit(min(limit, 100)).offset(offset)
    return list(db.scalars(stmt))


def unread_count(db: Session, user: User) -> int:
    return (
        db.scalar(
            select(func.count(Notification.id)).where(
                Notification.user_id == user.id, Notification.read.is_(False)
            )
        )
        or 0
    )


def mark_all_read(db: Session, user: User) -> None:
    db.execute(
        update(Notification)
        .where(Notification.user_id == user.id, Notification.read.is_(False))
        .values(read=True)
    )
    db.commit()


def mark_read(db: Session, user: User, notification_id: int) -> None:
    n = db.get(Notification, notification_id)
    if not n or n.user_id != user.id:
        raise NotFound("Notificación no encontrada")
    n.read = True
    db.commit()
