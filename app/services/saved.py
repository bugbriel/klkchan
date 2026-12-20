"""Publicaciones guardadas."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Post, SavedPost, User


def is_saved(db: Session, viewer: User | None, post_id: int) -> bool:
    if viewer is None:
        return False
    return (
        db.scalar(
            select(SavedPost.id).where(SavedPost.user_id == viewer.id, SavedPost.post_id == post_id)
        )
        is not None
    )


def set_saved(db: Session, user: User, post: Post, saved: bool) -> None:
    row = db.scalar(
        select(SavedPost).where(SavedPost.user_id == user.id, SavedPost.post_id == post.id)
    )
    if saved and row is None:
        db.add(SavedPost(user_id=user.id, post_id=post.id))
    elif not saved and row is not None:
        db.delete(row)
    db.commit()


def list_saved(db: Session, user: User, limit: int = 20, offset: int = 0) -> list[Post]:
    stmt = (
        select(Post)
        .join(SavedPost, SavedPost.post_id == Post.id)
        .where(SavedPost.user_id == user.id, Post.deleted.is_(False))
        .order_by(SavedPost.id.desc())
        .limit(max(1, min(limit, 50)))
        .offset(offset)
    )
    return list(db.scalars(stmt))
