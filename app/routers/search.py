from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import get_current_user_optional
from ..services import post_out

router = APIRouter(tags=["búsqueda"])


def _like(q: str) -> str:
    """Escapa % y _ para que el texto buscado se trate de forma literal."""
    return "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


@router.get("/search/posts", response_model=list[s.PostOut])
def search_posts(
    q: str = Query(min_length=2, max_length=100),
    community: str | None = None,
    limit: int = 20,
    offset: int = 0,
    db: Session = Depends(get_db),
    viewer: m.User | None = Depends(get_current_user_optional),
):
    pat = _like(q.lower())
    stmt = select(m.Post).where(
        m.Post.deleted.is_(False),
        or_(
            func.lower(m.Post.title).like(pat, escape="\\"),
            func.lower(m.Post.body).like(pat, escape="\\"),
        ),
    )
    if community:
        stmt = stmt.join(m.Community, m.Community.id == m.Post.community_id).where(
            m.Community.slug == community.lower()
        )
    rows = db.scalars(stmt.order_by(m.Post.id.desc()).limit(min(limit, 50)).offset(offset))
    return [post_out(db, p, viewer) for p in rows]


@router.get("/search/communities", response_model=list[s.CommunityOut])
def search_communities(
    q: str = Query(min_length=2, max_length=100),
    limit: int = 20,
    db: Session = Depends(get_db),
    viewer: m.User | None = Depends(get_current_user_optional),
):
    from .communities import _out  # evita duplicar el cálculo de miembros

    pat = _like(q.lower())
    rows = db.scalars(
        select(m.Community)
        .where(
            or_(
                func.lower(m.Community.name).like(pat, escape="\\"),
                func.lower(m.Community.slug).like(pat, escape="\\"),
                func.lower(m.Community.description).like(pat, escape="\\"),
            )
        )
        .order_by(m.Community.name)
        .limit(min(limit, 50))
    )
    return [_out(db, c, viewer) for c in rows]


@router.get("/search/users", response_model=list[s.UserOut])
def search_users(
    q: str = Query(min_length=2, max_length=50),
    limit: int = 20,
    db: Session = Depends(get_db),
):
    """Solo por nombre de usuario (nunca por correo)."""
    pat = _like(q.lower())
    return db.scalars(
        select(m.User)
        .where(func.lower(m.User.username).like(pat, escape="\\"))
        .order_by(m.User.username)
        .limit(min(limit, 50))
    ).all()
