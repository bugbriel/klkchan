"""Líneas de tiempo y ranking de publicaciones."""
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Community, Membership, Post, PostTag, Tag, User

MAX_PAGE = 50
HOT_CANDIDATES = 500


def hot_rank(score: int, created_at: datetime, now: datetime | None = None) -> float:
    """Ranking tipo Reddit/Hacker News: puntos con decaimiento por antigüedad.

    Al ordenar una lista hay que pasar el mismo `now` a todas: si cada una lee el reloj, dos
    publicaciones empatadas pueden quedar en un orden distinto en cada petición."""
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=timezone.utc)
    age_h = ((now or datetime.now(timezone.utc)) - created_at).total_seconds() / 3600
    return (max(score, 0) + 1) / (age_h + 2) ** 1.5


def query_posts(
    db: Session,
    where: list,
    sort: str = "new",
    limit: int = 20,
    offset: int = 0,
    max_id: int | None = None,
) -> list[Post]:
    """Lista publicaciones. `new` admite `max_id` (paginación estilo Mastodon);
    `top` y `hot` usan `offset`."""
    limit = max(1, min(limit, MAX_PAGE))
    stmt = select(Post).where(Post.deleted.is_(False), *where)
    if sort == "new":
        if max_id:
            stmt = stmt.where(Post.id < max_id)
        return list(db.scalars(stmt.order_by(Post.id.desc()).limit(limit).offset(offset)))
    if sort == "top":
        stmt = stmt.order_by(Post.score.desc(), Post.id.desc())
        return list(db.scalars(stmt.limit(limit).offset(offset)))
    # hot: candidatas recientes ordenadas por ranking con decaimiento
    candidates = list(db.scalars(stmt.order_by(Post.id.desc()).limit(HOT_CANDIDATES)))
    now = datetime.now(timezone.utc)
    candidates.sort(key=lambda p: hot_rank(p.score, p.created_at, now), reverse=True)
    return candidates[offset : offset + limit]


def public_timeline(db: Session, **page) -> list[Post]:
    return query_posts(db, [], **page)


def home_timeline(db: Session, user: User, **page) -> list[Post]:
    """Publicaciones de las comunidades a las que pertenece `user`."""
    joined = select(Membership.community_id).where(Membership.user_id == user.id)
    return query_posts(db, [Post.community_id.in_(joined)], **page)


def community_timeline(db: Session, community: Community, **page) -> list[Post]:
    return query_posts(db, [Post.community_id == community.id], **page)


def tag_timeline(db: Session, name: str, **page) -> list[Post]:
    tagged = (
        select(PostTag.post_id)
        .join(Tag, Tag.id == PostTag.tag_id)
        .where(Tag.name == name.lower().lstrip("#"))
    )
    return query_posts(db, [Post.id.in_(tagged)], **page)


def user_public_posts(db: Session, user: User, limit: int = 20, offset: int = 0) -> list[Post]:
    """Solo publicaciones NO anónimas: el anonimato nunca debe filtrarse por el perfil."""
    return list(
        db.scalars(
            select(Post)
            .where(
                Post.author_id == user.id,
                Post.is_anonymous.is_(False),
                Post.deleted.is_(False),
            )
            .order_by(Post.id.desc())
            .limit(min(limit, MAX_PAGE))
            .offset(offset)
        )
    )
