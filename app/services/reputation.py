from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Comment, Community, Post, User

LEVELS = [(1000, "Leyenda"), (200, "Cacique"), (50, "Compay"), (10, "Vecino"), (0, "Novato")]


def reputation(karma: int, posts: int, comments: int, founder: bool) -> tuple[str, list[str]]:
    """Nivel por karma e insignias derivadas (solo actividad pública, no anónima)."""
    level = next((name for threshold, name in LEVELS if karma >= threshold), LEVELS[-1][1])
    badges = []
    if founder:
        badges.append("Fundador")
    if posts >= 10:
        badges.append("Publicador")
    if comments >= 50:
        badges.append("Conversador")
    if karma >= 100:
        badges.append("Querido")
    return level, badges


def user_stats(db: Session, user: User) -> dict:
    """Karma, conteos, nivel e insignias. Nunca cuenta contenido anónimo."""
    post_score, post_count = db.execute(
        select(func.coalesce(func.sum(Post.score), 0), func.count(Post.id)).where(
            Post.author_id == user.id, Post.deleted.is_(False), Post.is_anonymous.is_(False)
        )
    ).one()
    comment_score, comment_count = db.execute(
        select(func.coalesce(func.sum(Comment.score), 0), func.count(Comment.id)).where(
            Comment.author_id == user.id,
            Comment.deleted.is_(False),
            Comment.is_anonymous.is_(False),
        )
    ).one()
    karma = int(post_score) + int(comment_score)
    founded = db.scalar(select(func.count(Community.id)).where(Community.created_by == user.id))
    level, badges = reputation(karma, post_count, comment_count, bool(founded))
    return {
        "karma": karma,
        "post_count": post_count,
        "comment_count": comment_count,
        "level": level,
        "badges": badges,
    }
