from sqlalchemy import update
from sqlalchemy.orm import Session

from app.models import Comment, Post


def set_comment_deleted(db: Session, comment: Comment, deleted: bool) -> None:
    """Elimina o restaura un comentario y mantiene al día el contador de su publicación."""
    changed = db.execute(
        update(Comment).where(Comment.id == comment.id, Comment.deleted.is_(not deleted)).values(deleted=deleted)
    ).rowcount
    if changed:  # dos borrados a la vez no descuentan dos veces
        step = -1 if deleted else 1
        db.execute(update(Post).where(Post.id == comment.post_id).values(comment_count=Post.comment_count + step))
