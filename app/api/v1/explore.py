"""Explorar y líneas de tiempo, inspirado en la API de Mastodon (/timelines, /trends)."""
from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_current_user, get_current_user_optional, get_db
from app.models import User
from app.services import feed, presenters, trends

router = APIRouter(tags=["explorar"])

Sort = Literal["hot", "new", "top"]


@router.get("/timelines/public", response_model=list[s.PostOut])
def public_timeline(
    sort: Sort = "new",
    limit: int = 20,
    offset: int = 0,
    max_id: int | None = None,
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_current_user_optional),
):
    rows = feed.public_timeline(db, sort=sort, limit=limit, offset=offset, max_id=max_id)
    return presenters.posts_out(db, rows, viewer)


@router.get("/timelines/home", response_model=list[s.PostOut])
def home_timeline(
    sort: Sort = "hot",
    limit: int = 20,
    offset: int = 0,
    max_id: int | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Publicaciones de las comunidades a las que perteneces."""
    rows = feed.home_timeline(db, user, sort=sort, limit=limit, offset=offset, max_id=max_id)
    return presenters.posts_out(db, rows, user)


@router.get("/trends/posts", response_model=list[s.PostOut])
def trending_posts(
    limit: int = 10,
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_current_user_optional),
):
    rows = feed.public_timeline(db, sort="hot", limit=min(limit, 30))
    return presenters.posts_out(db, rows, viewer)


@router.get("/trends/tags", response_model=list[s.TrendingTag])
def trending_tags(limit: int = 10, db: Session = Depends(get_db)):
    return trends.trending_tags(db, limit)


@router.get("/trends/communities", response_model=list[s.TrendingCommunity])
def trending_communities(limit: int = 10, db: Session = Depends(get_db)):
    return trends.trending_communities(db, limit)


@router.get("/tags/{name}/posts", response_model=list[s.PostOut])
def tag_timeline(
    name: str,
    sort: Sort = "new",
    limit: int = 20,
    offset: int = 0,
    max_id: int | None = None,
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_current_user_optional),
):
    rows = feed.tag_timeline(db, name, sort=sort, limit=limit, offset=offset, max_id=max_id)
    return presenters.posts_out(db, rows, viewer)
