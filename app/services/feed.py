"""Líneas de tiempo y ranking de publicaciones."""
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Community, Membership, Post, PostTag, Tag, User

MAX_PAGE = 50
HOT_CANDIDATES = 500


def hot_rank(score: int, created_at: datetime) -> float:
    """Ranking tipo Reddit/Hacker News: puntos con decaimiento por antigüedad."""
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=timezone.utc)
    age_h = (datetime.now(timezone.utc) - created_at).total_seconds() / 3600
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
    # Para ordenar bastan tres columnas; el texto solo se carga de las que se van a mostrar.
    ranked = db.execute(stmt.with_only_columns(Post.id, Post.score, Post.created_at)
                        .order_by(Post.id.desc()).limit(HOT_CANDIDATES)).all()
    ranked.sort(key=lambda row: hot_rank(row.score, row.created_at), reverse=True)
    ids = [row.id for row in ranked[offset : offset + limit]]
    if not ids:
        return []
    found = {p.id: p for p in db.scalars(select(Post).where(Post.id.in_(ids)))}
    return [found[i] for i in ids if i in found]


def public_timeline(db: Session, **page) -> list[Post]:
    return query_posts(db, [], **page)


def home_timeline(db: Session, user: User, **page) -> list[Post]:
    """Publicaciones de las comunidades a las que pertenece `user`."""
    joined = select(Membership.community_id).where(Membership.user_id == user.id)
    return query_posts(db, [Post.community_id.in_(joined)], **page)


def community_timeline(db: Session, community: Community, sort: str = "new", limit: int = 20, offset: int = 0, max_id: int | None = None) -> list[Post]:
    """Las fijadas van primero, sea cual sea el orden; el resto, a continuación."""
    mine = Post.community_id == community.id
    pinned = list(db.scalars(
        select(Post).where(mine, Post.pinned_at.is_not(None), Post.deleted.is_(False)).order_by(Post.pinned_at.desc())
    ))
    limit = max(1, min(limit, MAX_PAGE))
    top = [] if max_id else pinned[offset : offset + limit]
    if len(top) == limit:
        return top
    rest = query_posts(
        db, [mine, Post.pinned_at.is_(None)], sort=sort, limit=limit - len(top),
        offset=max(0, offset - len(pinned)) if not max_id else offset, max_id=max_id,
    )
    return top + rest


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
