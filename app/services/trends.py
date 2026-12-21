from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import schemas as s
from app.core.clock import utcnow
from app.models import Community, Post, PostTag, Tag

MAX_TRENDS = 30


def trending_tags(db: Session, limit: int = 10, days: int = 7) -> list[s.TrendingTag]:
    since = utcnow() - timedelta(days=days)
    rows = db.execute(
        select(Tag.name, func.count(Post.id).label("n"))
        .join(PostTag, PostTag.tag_id == Tag.id)
        .join(Post, Post.id == PostTag.post_id)
        .where(Post.created_at >= since, Post.deleted.is_(False))
        .group_by(Tag.name)
        .order_by(func.count(Post.id).desc(), Tag.name)
        .limit(min(limit, MAX_TRENDS))
    ).all()
    return [s.TrendingTag(name=n, posts=c) for n, c in rows]


def trending_communities(
    db: Session, limit: int = 10, hours: int = 24
) -> list[s.TrendingCommunity]:
    since = utcnow() - timedelta(hours=hours)
    rows = db.execute(
        select(Community.slug, Community.name, func.count(Post.id).label("n"))
        .join(Post, Post.community_id == Community.id)
        .where(Community.archived_at.is_(None))
        .where(Post.created_at >= since, Post.deleted.is_(False))
        .group_by(Community.id)
        .order_by(func.count(Post.id).desc())
        .limit(min(limit, MAX_TRENDS))
    ).all()
    return [s.TrendingCommunity(slug=sl, name=n, posts_24h=c) for sl, n, c in rows]
