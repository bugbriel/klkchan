from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_current_user_optional, get_db
from app.models import User
from app.services import presenters
from app.services import search as search_service

router = APIRouter(prefix="/search", tags=["búsqueda"])


@router.get("/posts", response_model=list[s.PostOut])
def search_posts(
    q: str = Query(min_length=2, max_length=100),
    community: str | None = None,
    limit: int = 20,
    offset: int = 0,
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_current_user_optional),
):
    rows = search_service.search_posts(db, q, community, limit, offset)
    return presenters.posts_out(db, rows, viewer)


@router.get("/communities", response_model=list[s.CommunityOut])
def search_communities(
    q: str = Query(min_length=2, max_length=100),
    limit: int = 20,
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_current_user_optional),
):
    rows = search_service.search_communities(db, q, limit)
    return [presenters.community_out(db, c, viewer) for c in rows]


@router.get("/users", response_model=list[s.UserOut])
def search_users(
    q: str = Query(min_length=2, max_length=50),
    limit: int = 20,
    db: Session = Depends(get_db),
):
    return search_service.search_users(db, q, limit)
