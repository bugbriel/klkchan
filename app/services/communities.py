from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import BadRequest, Conflict, Forbidden, NotFound
from app.services import audit
from app.models import Community, Membership, Post, User
from app.schemas.community import CommunityCreate, CommunityUpdate
from app.services.search import contains, like_pattern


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


def can_manage(db: Session, user: User, community_id: int) -> bool:
    """Gestionar = cambiar reglas y nombrar moderadores. Solo el fundador o un admin del sitio.
    Un moderador NO puede: su papel es solo moderar contenido."""
    if user.is_admin:
        return True
    mem = get_membership(db, user, community_id)
    return bool(mem and mem.role == "admin")


def require_manage(db: Session, user: User, community: Community) -> None:
    if not can_manage(db, user, community.id):
        raise Forbidden("Solo el fundador de la comunidad puede hacer esto")


def rules_list(c: Community) -> list[str]:
    return [line.strip() for line in (c.rules or "").splitlines() if line.strip()]


def update_community(db: Session, user: User, c: Community, data: CommunityUpdate) -> Community:
    require_manage(db, user, c)
    changed = []
    if data.description is not None and data.description.strip() != c.description:
        c.description = data.description.strip()
        changed.append("descripción")
    if data.rules is not None:
        clean = [r.strip() for r in data.rules if r.strip()]
        if any(len(r) > 200 for r in clean):
            raise BadRequest("Cada regla puede tener hasta 200 caracteres")
        text = "\n".join(clean)
        if len(text) > 2000:
            raise BadRequest("Las reglas suman más de 2000 caracteres; acórtalas")
        if text != (c.rules or ""):
            c.rules = text
            changed.append("reglas")
    if data.allow_anonymous is not None and data.allow_anonymous != c.allow_anonymous:
        c.allow_anonymous = data.allow_anonymous
        changed.append("anónimos")
    if changed:
        audit.record(db, user, "community.edit", "community", c.id, f"c/{c.slug}", "Cambió: " + ", ".join(changed))
    db.commit()
    return c


def _find_user(db: Session, username: str) -> User | None:
    return db.scalar(select(User).where(func.lower(User.username) == username.lower().lstrip("@")))


def add_moderator(db: Session, actor: User, c: Community, username: str) -> None:
    require_manage(db, actor, c)
    target = _find_user(db, username)
    if not target:
        raise NotFound("Usuario no encontrado")
    if target.suspended_at is not None:
        raise BadRequest("No se puede nombrar moderador a un usuario suspendido")
    mem = get_membership(db, target, c.id)
    if mem is None:
        db.add(Membership(user_id=target.id, community_id=c.id, role="moderator"))
    elif mem.role == "member":
        mem.role = "moderator"
    else:
        raise BadRequest("Ya es moderador de esta comunidad")
    audit.record(db, actor, "community.mod_add", "community", c.id, f"c/{c.slug}", f"@{target.username}")
    db.commit()


def remove_moderator(db: Session, actor: User, c: Community, username: str) -> None:
    require_manage(db, actor, c)
    target = _find_user(db, username)
    mem = target and get_membership(db, target, c.id)
    if not mem or mem.role not in ("moderator", "admin"):
        raise NotFound("Ese usuario no es moderador de la comunidad")
    if mem.role == "admin":
        raise BadRequest("No se puede quitar al fundador de la comunidad")
    mem.role = "member"
    audit.record(db, actor, "community.mod_remove", "community", c.id, f"c/{c.slug}", f"@{target.username}")
    db.commit()


def team(db: Session, user: User, c: Community):
    if not can_moderate(db, user, c.id):
        raise Forbidden("Solo el equipo de la comunidad")
    rows = db.execute(
        select(User.username, Membership.role)
        .join(Membership, Membership.user_id == User.id)
        .where(Membership.community_id == c.id, Membership.role.in_(("moderator", "admin")))
        .order_by(Membership.role, User.username)
    ).all()
    return rows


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
    posts = (
        select(func.count(Post.id))
        .where(Post.community_id == Community.id, Post.deleted.is_(False))
        .correlate(Community)
        .scalar_subquery()
    )
    members = select(func.count(Membership.id)).where(Membership.community_id == Community.id).correlate(Community).scalar_subquery()
    # Primero las que tienen actividad; entre las vacías, por nombre.
    stmt = select(Community).where(Community.archived_at.is_(None)).order_by((posts + members).desc(), Community.name)
    if member is not None:
        stmt = stmt.join(Membership, Membership.community_id == Community.id).where(
            Membership.user_id == member.id
        )
    if kind:
        stmt = stmt.where(Community.kind == kind)
    if q:
        like = like_pattern(q)
        stmt = stmt.where(contains(Community.name, like) | contains(Community.slug, like))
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
        try:
            db.commit()
        except IntegrityError:  # doble clic: otra petición ya creó la membresía
            db.rollback()


def leave(db: Session, user: User, community: Community) -> None:
    mem = get_membership(db, user, community.id)
    if mem and mem.role == "admin":
        raise BadRequest("Eres el fundador: no puedes salir de tu comunidad")
    if mem:
        db.delete(mem)
        db.commit()
