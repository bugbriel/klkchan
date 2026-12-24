from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.errors import NotFound
from app.core.text import hide_spoilers, plain_title, unescape
from app.models import Comment, Notification, Post, User
from app.schemas.notification import NotificationOut


def visible_notifications(user: User):
    # Deleted content must not remain discoverable through notification metadata.
    return (
        select(Notification)
        .join(Post, Notification.post_id == Post.id)
        .outerjoin(Comment, Notification.comment_id == Comment.id)
        .where(Notification.user_id == user.id, Post.deleted.is_(False))
        .where((Notification.comment_id.is_(None)) | (Comment.deleted.is_(False)))
    )


def notify(
    db: Session, recipient_id: int, actor_id: int, kind: str, post_id: int, comment_id: int | None
) -> None:
    """Crea un aviso (sin confirmar la transacción). No avisa de acciones sobre uno mismo."""
    if recipient_id != actor_id:
        db.add(
            Notification(user_id=recipient_id, kind=kind, post_id=post_id, comment_id=comment_id)
        )


def list_notifications(
    db: Session, user: User, unread_only: bool = False, limit: int = 30, offset: int = 0,
    before_id: int | None = None,
) -> list[Notification]:
    stmt = visible_notifications(user)
    if unread_only:
        stmt = stmt.where(Notification.read.is_(False))
    if before_id is not None:
        stmt = stmt.where(Notification.id < before_id)
    stmt = stmt.order_by(Notification.id.desc()).limit(min(limit, 100)).offset(offset)
    return list(db.scalars(stmt))


def unread_count(db: Session, user: User) -> int:
    visible = visible_notifications(user).where(Notification.read.is_(False)).subquery()
    return db.scalar(select(func.count()).select_from(visible)) or 0


def mark_all_read(db: Session, user: User) -> None:
    db.execute(
        update(Notification)
        .where(Notification.id.in_(visible_notifications(user).with_only_columns(Notification.id)), Notification.read.is_(False))
        .values(read=True)
    )
    db.commit()


def mark_read(db: Session, user: User, notification_id: int) -> None:
    n = db.scalar(visible_notifications(user).where(Notification.id == notification_id))
    if not n:
        raise NotFound("Notificación no encontrada")
    n.read = True
    db.commit()


def with_context(db: Session, rows: list[Notification]) -> list[NotificationOut]:
    """Añade el título de la publicación y el comienzo del comentario."""
    post_ids = {n.post_id for n in rows}
    comment_ids = {n.comment_id for n in rows if n.comment_id}
    titles = dict(db.execute(select(Post.id, Post.title).where(Post.id.in_(post_ids))).all())
    bodies = dict(db.execute(select(Comment.id, Comment.body).where(Comment.id.in_(comment_ids))).all())
    result = []
    for n in rows:
        item = NotificationOut.model_validate(n)
        item.post_title = plain_title(titles.get(n.post_id, ""))
        text = " ".join(unescape(hide_spoilers(bodies.get(n.comment_id, ""))).split())
        item.excerpt = text if len(text) <= 100 else text[:99].rstrip() + "…"
        if n.comment_id and not item.excerpt:
            item.excerpt = "[imagen]"
        result.append(item)
    return result
