from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import Conflict, NotFound
from app.models import Community, Membership, User
from app.schemas.community import CommunityCreate


def get_by_slug(db: Session, slug: str) -> Community:
    c = db.scalar(select(Community).where(Community.slug == slug.lower()))
    if not c:
        raise NotFound("Comunidad no encontrada")
    return c


def get_membership(db: Session, user: User, community_id: int) -> Membership | None:
    return db.scalar(
        select(Membership).where(
            Membership.user_id == user.id, Membership.community_id == community_id
        )
    )


def can_moderate(db: Session, user: User, community_id: int) -> bool:
    if user.is_admin:
        return True
    mem = get_membership(db, user, community_id)
    return bool(mem and mem.role in ("moderator", "admin"))


def member_count(db: Session, community: Community) -> int:
    return (
        db.scalar(select(func.count(Membership.id)).where(Membership.community_id == community.id))
        or 0
    )


def list_communities(
    db: Session,
    kind: str | None = None,
    q: str | None = None,
    limit: int = 50,
    offset: int = 0,
    member: User | None = None,
) -> list[Community]:
    stmt = select(Community).where(Community.archived_at.is_(None)).order_by(Community.name)
    if member is not None:
        stmt = stmt.join(Membership, Membership.community_id == Community.id).where(
            Membership.user_id == member.id
        )
    if kind:
        stmt = stmt.where(Community.kind == kind)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(func.lower(Community.name).like(like) | func.lower(Community.slug).like(like))
    return list(db.scalars(stmt.limit(min(limit, 100)).offset(offset)))


def create_community(db: Session, user: User, data: CommunityCreate) -> Community:
    if db.scalar(select(Community).where(Community.slug == data.slug)):
        raise Conflict("Ya existe una comunidad con ese nombre corto")
    c = Community(**data.model_dump(), created_by=user.id)
    db.add(c)
    db.flush()
    db.add(Membership(user_id=user.id, community_id=c.id, role="admin"))
    db.commit()
    return c


def join(db: Session, user: User, community: Community) -> None:
    if not get_membership(db, user, community.id):
        db.add(Membership(user_id=user.id, community_id=community.id))
        db.commit()


def leave(db: Session, user: User, community: Community) -> None:
    mem = get_membership(db, user, community.id)
    if mem:
        db.delete(mem)
        db.commit()
