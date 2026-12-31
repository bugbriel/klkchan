from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import Community, Post, User


_ACCENTS, _PLAIN = "áéíóúü", "aeiouu"


def like_pattern(q: str) -> str:
    """Patrón sin tildes; escapa % y _ para que el texto buscado se trate de forma literal."""
    q = q.lower().translate(str.maketrans(_ACCENTS, _PLAIN))
    return "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


def contains(column, pattern: str):
    """LIKE que no distingue mayúsculas ni tildes: «san jose» encuentra «San José»."""
    text = func.lower(column)
    for accented, plain in zip(_ACCENTS, _PLAIN):
        # SQLite no pasa a minúscula las letras con tilde, por eso van las dos.
        text = func.replace(func.replace(text, accented, plain), accented.upper(), plain)
    return text.like(pattern, escape="\\")


def search_posts(
    db: Session, q: str, community: str | None = None, limit: int = 20, offset: int = 0
) -> list[Post]:
    pat = like_pattern(q)
    stmt = select(Post).where(
        Post.deleted.is_(False), or_(contains(Post.title, pat), contains(Post.body, pat))
    )
    if community:
        stmt = stmt.join(Community, Community.id == Post.community_id).where(
            Community.slug == community.lower()
        )
    return list(db.scalars(stmt.order_by(Post.id.desc()).limit(min(limit, 50)).offset(offset)))


def search_communities(db: Session, q: str, limit: int = 20) -> list[Community]:
    pat = like_pattern(q)
    return list(
        db.scalars(
            select(Community)
            .where(
                or_(
                    contains(Community.name, pat),
                    contains(Community.slug, pat),
                    contains(Community.description, pat),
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
            .where(contains(User.username, like_pattern(q)), User.deleted_at.is_(None))
            .order_by(User.username)
            .limit(min(limit, 50))
        )
    )
