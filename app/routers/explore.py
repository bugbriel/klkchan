"""Explorar y líneas de tiempo, inspirado en la API de Mastodon (/timelines, /trends)."""
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import get_current_user, get_current_user_optional
from ..models import utcnow
from ..services import post_out, query_posts

router = APIRouter(tags=["explorar"])

Sort = Literal["hot", "new", "top"]


@router.get("/timelines/public", response_model=list[s.PostOut])
def public_timeline(
    sort: Sort = "new",
    limit: int = 20,
    offset: int = 0,
    max_id: int | None = None,
    db: Session = Depends(get_db),
    viewer: m.User | None = Depends(get_current_user_optional),
):
    posts = query_posts(db, [], sort, limit, offset, max_id)
    return [post_out(db, p, viewer) for p in posts]


@router.get("/timelines/home", response_model=list[s.PostOut])
def home_timeline(
    sort: Sort = "hot",
    limit: int = 20,
    offset: int = 0,
    max_id: int | None = None,
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """Publicaciones de las comunidades a las que perteneces."""
    joined = select(m.Membership.community_id).where(m.Membership.user_id == user.id)
    posts = query_posts(db, [m.Post.community_id.in_(joined)], sort, limit, offset, max_id)
    return [post_out(db, p, user) for p in posts]


@router.get("/trends/posts", response_model=list[s.PostOut])
def trending_posts(
    limit: int = 10,
    db: Session = Depends(get_db),
    viewer: m.User | None = Depends(get_current_user_optional),
):
    posts = query_posts(db, [], "hot", min(limit, 30), 0, None)
    return [post_out(db, p, viewer) for p in posts]


@router.get("/trends/tags", response_model=list[s.TrendingTag])
def trending_tags(limit: int = 10, db: Session = Depends(get_db)):
    since = utcnow() - timedelta(days=7)
    rows = db.execute(
        select(m.Tag.name, func.count(m.Post.id).label("n"))
        .join(m.PostTag, m.PostTag.tag_id == m.Tag.id)
        .join(m.Post, m.Post.id == m.PostTag.post_id)
        .where(m.Post.created_at >= since, m.Post.deleted.is_(False))
        .group_by(m.Tag.name)
        .order_by(func.count(m.Post.id).desc(), m.Tag.name)
        .limit(min(limit, 30))
    ).all()
    return [s.TrendingTag(name=n, posts=c) for n, c in rows]


@router.get("/trends/communities", response_model=list[s.TrendingCommunity])
def trending_communities(limit: int = 10, db: Session = Depends(get_db)):
    since = utcnow() - timedelta(hours=24)
    rows = db.execute(
        select(m.Community.slug, m.Community.name, func.count(m.Post.id).label("n"))
        .join(m.Post, m.Post.community_id == m.Community.id)
        .where(m.Post.created_at >= since, m.Post.deleted.is_(False))
        .group_by(m.Community.id)
        .order_by(func.count(m.Post.id).desc())
        .limit(min(limit, 30))
    ).all()
    return [s.TrendingCommunity(slug=sl, name=n, posts_24h=c) for sl, n, c in rows]


@router.get("/tags/{name}/posts", response_model=list[s.PostOut])
def tag_timeline(
    name: str,
    sort: Sort = "new",
    limit: int = 20,
    offset: int = 0,
    max_id: int | None = None,
    db: Session = Depends(get_db),
    viewer: m.User | None = Depends(get_current_user_optional),
):
    tagged = (
        select(m.PostTag.post_id)
        .join(m.Tag, m.Tag.id == m.PostTag.tag_id)
        .where(m.Tag.name == name.lower().lstrip("#"))
    )
    posts = query_posts(db, [m.Post.id.in_(tagged)], sort, limit, offset, max_id)
    return [post_out(db, p, viewer) for p in posts]
