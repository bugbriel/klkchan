from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import Community, Post, User


def _like(q: str) -> str:
    """Escapa % y _ para que el texto buscado se trate de forma literal."""
    return "%" + q.lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


def _contains(column, pattern: str):
    return func.lower(column).like(pattern, escape="\\")


def search_posts(
    db: Session, q: str, community: str | None = None, limit: int = 20, offset: int = 0
) -> list[Post]:
    pat = _like(q)
    stmt = select(Post).where(
        Post.deleted.is_(False), or_(_contains(Post.title, pat), _contains(Post.body, pat))
    )
    if community:
        stmt = stmt.join(Community, Community.id == Post.community_id).where(
            Community.slug == community.lower()
        )
    return list(db.scalars(stmt.order_by(Post.id.desc()).limit(min(limit, 50)).offset(offset)))


def search_communities(db: Session, q: str, limit: int = 20) -> list[Community]:
    pat = _like(q)
    return list(
        db.scalars(
            select(Community)
            .where(
                or_(
                    _contains(Community.name, pat),
                    _contains(Community.slug, pat),
                    _contains(Community.description, pat),
                )
            )
            .order_by(Community.name)
            .limit(min(limit, 50))
        )
    )


def search_users(db: Session, q: str, limit: int = 20) -> list[User]:
    """Solo por nombre de usuario (nunca por correo)."""
    return list(
        db.scalars(
            select(User)
            .where(_contains(User.username, _like(q)))
            .order_by(User.username)
            .limit(min(limit, 50))
        )
    )
