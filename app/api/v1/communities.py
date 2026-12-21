from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_current_user, get_current_user_optional, get_db
from app.api.rate_limits import by_user
from app.models import User
from app.services import communities, feed, posts, presenters

router = APIRouter(prefix="/communities", tags=["comunidades"])


@router.get("", response_model=list[s.CommunityOut])
def list_communities(
    kind: str | None = None,
    q: str | None = None,
    mine: bool = False,
    limit: int = 50,
    offset: int = 0,
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_current_user_optional),
):
    rows = communities.list_communities(db, kind, q, limit, offset, member=viewer if mine else None)
    if mine and viewer is None:
        rows = []
    return [presenters.community_out(db, c, viewer) for c in rows]


@router.post("", response_model=s.CommunityOut, status_code=201, dependencies=[Depends(by_user("community", 5, 3600))])
def create_community(
    data: s.CommunityCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return presenters.community_out(db, communities.create_community(db, user, data), user)


@router.get("/{slug}", response_model=s.CommunityOut)
def get_community(
    slug: str,
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_current_user_optional),
):
    return presenters.community_out(db, communities.get_by_slug(db, slug), viewer)


@router.patch("/{slug}", response_model=s.CommunityOut, summary="Editar reglas y descripción (solo el fundador)")
def update_community(
    slug: str,
    data: s.CommunityUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = communities.update_community(db, user, communities.get_by_slug(db, slug), data)
    return presenters.community_out(db, c, user)


@router.get("/{slug}/team", response_model=s.CommunityTeam, summary="Equipo de moderación")
def team(slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = communities.get_by_slug(db, slug)
    rows = communities.team(db, user, c)
    return s.CommunityTeam(
        members=[s.TeamMember(username=u, role=r) for u, r in rows],
        can_manage=communities.can_manage(db, user, c.id),
    )


@router.post("/{slug}/moderators", response_model=s.CommunityTeam, summary="Nombrar moderador (solo el fundador)")
def add_moderator(slug: str, data: s.ModeratorIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = communities.get_by_slug(db, slug)
    communities.add_moderator(db, user, c, data.username)
    return team(slug, user, db)


@router.delete("/{slug}/moderators/{username}", response_model=s.CommunityTeam, summary="Quitar moderador (solo el fundador)")
def remove_moderator(slug: str, username: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = communities.get_by_slug(db, slug)
    communities.remove_moderator(db, user, c, username)
    return team(slug, user, db)


@router.post("/{slug}/join", status_code=204)
def join(slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    communities.join(db, user, communities.get_by_slug(db, slug))


@router.delete("/{slug}/join", status_code=204)
def leave(slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    communities.leave(db, user, communities.get_by_slug(db, slug))


@router.get("/{slug}/posts", response_model=list[s.PostOut])
def community_posts(
    slug: str,
    sort: Literal["hot", "new", "top"] = "hot",
    limit: int = 20,
    offset: int = 0,
    max_id: int | None = None,
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_current_user_optional),
):
    c = communities.get_by_slug(db, slug)
    rows = feed.community_timeline(db, c, sort=sort, limit=limit, offset=offset, max_id=max_id)
    return presenters.posts_out(db, rows, viewer)


@router.post(
    "/{slug}/posts",
    response_model=s.PostOut,
    status_code=201,
    dependencies=[Depends(by_user("post", 10, 60))],
)
def create_post(
    slug: str,
    data: s.PostCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = communities.get_by_slug(db, slug)
    return presenters.post_out(db, posts.create_post(db, user, c, data), user)
