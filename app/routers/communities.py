from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import get_current_user, get_current_user_optional
from ..ratelimit import by_user
from ..services import get_membership, post_out, query_posts, sync_tags

router = APIRouter(prefix="/communities", tags=["comunidades"])


def _get(db: Session, slug: str) -> m.Community:
    c = db.scalar(select(m.Community).where(m.Community.slug == slug.lower()))
    if not c:
        raise HTTPException(404, "Comunidad no encontrada")
    return c


def _out(db: Session, c: m.Community, viewer: m.User | None) -> s.CommunityOut:
    count = db.scalar(
        select(func.count(m.Membership.id)).where(m.Membership.community_id == c.id)
    )
    is_member = bool(viewer and get_membership(db, viewer, c.id))
    return s.CommunityOut(
        id=c.id,
        slug=c.slug,
        name=c.name,
        description=c.description,
        kind=c.kind,
        allow_anonymous=c.allow_anonymous,
        member_count=count or 0,
        is_member=is_member,
    )


@router.get("", response_model=list[s.CommunityOut])
def list_communities(
    kind: str | None = None,
    q: str | None = None,
    limit: int = 50,
    offset: int = 0,
    db: Session = Depends(get_db),
    viewer: m.User | None = Depends(get_current_user_optional),
):
    stmt = select(m.Community).order_by(m.Community.name)
    if kind:
        stmt = stmt.where(m.Community.kind == kind)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(
            func.lower(m.Community.name).like(like) | func.lower(m.Community.slug).like(like)
        )
    rows = db.scalars(stmt.limit(min(limit, 100)).offset(offset)).all()
    return [_out(db, c, viewer) for c in rows]


@router.post("", response_model=s.CommunityOut, status_code=201)
def create_community(
    data: s.CommunityCreate,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if db.scalar(select(m.Community).where(m.Community.slug == data.slug)):
        raise HTTPException(409, "Ya existe una comunidad con ese nombre corto")
    c = m.Community(**data.model_dump(), created_by=user.id)
    db.add(c)
    db.flush()
    db.add(m.Membership(user_id=user.id, community_id=c.id, role="admin"))
    db.commit()
    return _out(db, c, user)


@router.get("/{slug}", response_model=s.CommunityOut)
def get_community(
    slug: str,
    db: Session = Depends(get_db),
    viewer: m.User | None = Depends(get_current_user_optional),
):
    return _out(db, _get(db, slug), viewer)


@router.post("/{slug}/join", status_code=204)
def join(slug: str, user: m.User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = _get(db, slug)
    if not get_membership(db, user, c.id):
        db.add(m.Membership(user_id=user.id, community_id=c.id))
        db.commit()


@router.delete("/{slug}/join", status_code=204)
def leave(slug: str, user: m.User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = _get(db, slug)
    mem = get_membership(db, user, c.id)
    if mem:
        db.delete(mem)
        db.commit()


@router.get("/{slug}/posts", response_model=list[s.PostOut])
def community_posts(
    slug: str,
    sort: Literal["hot", "new", "top"] = "hot",
    limit: int = 20,
    offset: int = 0,
    max_id: int | None = None,
    db: Session = Depends(get_db),
    viewer: m.User | None = Depends(get_current_user_optional),
):
    c = _get(db, slug)
    posts = query_posts(db, [m.Post.community_id == c.id], sort, limit, offset, max_id)
    return [post_out(db, p, viewer) for p in posts]


@router.post(
    "/{slug}/posts",
    response_model=s.PostOut,
    status_code=201,
    dependencies=[Depends(by_user("post", 10, 60))],
)
def create_post(
    slug: str,
    data: s.PostCreate,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = _get(db, slug)
    if data.is_anonymous and not c.allow_anonymous:
        raise HTTPException(400, "Esta comunidad no permite publicaciones anónimas")
    kind = "image" if data.image_url else "link" if data.url else "text"
    post = m.Post(
        community_id=c.id,
        author_id=user.id,
        title=data.title,
        body=data.body,
        kind=kind,
        url=data.url,
        image_url=data.image_url,
        is_anonymous=data.is_anonymous,
    )
    db.add(post)
    db.flush()
    sync_tags(db, post)
    db.commit()
    return post_out(db, post, user)
