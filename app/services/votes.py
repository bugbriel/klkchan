from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Comment, Post, User, Vote


def my_vote(db: Session, viewer: User | None, target_type: str, target_id: int) -> int:
    if viewer is None:
        return 0
    v = db.scalar(
        select(Vote.value).where(
            Vote.user_id == viewer.id,
            Vote.target_type == target_type,
            Vote.target_id == target_id,
        )
    )
    return v or 0


def apply_vote(
    db: Session, user: User, target_type: str, target: Post | Comment, value: int
) -> tuple[int, int]:
    """Aplica/cambia/quita el voto de `user` y recalcula la puntuación. Devuelve (score, my_vote)."""
    # Bloquea la fila votada: dos votos a la vez no dejan la puntuación desfasada (Postgres).
    model = type(target)
    db.execute(select(model.id).where(model.id == target.id).with_for_update())
    vote = db.scalar(
        select(Vote).where(
            Vote.user_id == user.id,
            Vote.target_type == target_type,
            Vote.target_id == target.id,
        )
    )
    if value == 0:
        if vote:
            db.delete(vote)
    elif vote:
        vote.value = value
    else:
        db.add(Vote(user_id=user.id, target_type=target_type, target_id=target.id, value=value))
    db.flush()
    target.score = (
        db.scalar(
            select(func.coalesce(func.sum(Vote.value), 0)).where(
                Vote.target_type == target_type, Vote.target_id == target.id
            )
        )
        or 0
    )
    db.commit()
    return target.score, value
