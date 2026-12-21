"""Panel de administración del sitio (solo administradores globales)."""
from datetime import timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app import schemas as s
from app.core.clock import utcnow
from app.core.errors import BadRequest, Forbidden, NotFound
from app.services import audit, moderation, sessions
from app.services.reputation import user_stats
from app.models import AdsCampaign, Comment, Community, Membership, Post, Report, User


def require_site_admin(user: User) -> None:
    if not user.is_admin:
        raise Forbidden("Solo administradores del sitio")


def _count(db: Session, model, *where) -> int:
    return db.scalar(select(func.count(model.id)).where(*where)) or 0


def overview(db: Session) -> s.AdminOverview:
    now = utcnow()
    d1, d7 = now - timedelta(days=1), now - timedelta(days=7)
    days = []
    for i in range(6, -1, -1):
        start = (now - timedelta(days=i)).replace(hour=0, minute=0, second=0, microsecond=0)
        end = start + timedelta(days=1)
        days.append(
            s.DayCount(
                day=start.date().isoformat(),
                users=_count(db, User, User.created_at >= start, User.created_at < end),
                posts=_count(db, Post, Post.created_at >= start, Post.created_at < end),
                comments=_count(db, Comment, Comment.created_at >= start, Comment.created_at < end),
            )
        )
    return s.AdminOverview(
        users=_count(db, User),
        users_7d=_count(db, User, User.created_at >= d7),
        communities=_count(db, Community),
        posts=_count(db, Post, Post.deleted.is_(False)),
        posts_24h=_count(db, Post, Post.created_at >= d1, Post.deleted.is_(False)),
        comments=_count(db, Comment, Comment.deleted.is_(False)),
        comments_24h=_count(db, Comment, Comment.created_at >= d1, Comment.deleted.is_(False)),
        open_reports=_count(db, Report, Report.status == "open"),
        pending_campaigns=_count(db, AdsCampaign, AdsCampaign.status == "pending"),
        last_7_days=days,
    )


def _report_history(db: Session, u: User) -> dict[str, int]:
    """Antecedentes que un admin debe mirar antes de sancionar: lo denunciado contra el usuario,
    qué se confirmó y qué se descartó, y cómo se portan sus propias denuncias."""
    against = {"removed": 0, "dismissed": 0, "open": 0}
    for model, kind in ((Post, "post"), (Comment, "comment")):
        rows = db.execute(
            select(Report.status, func.count(func.distinct(Report.target_id)))
            .join(model, model.id == Report.target_id)
            .where(Report.target_type == kind, model.author_id == u.id)
            .group_by(Report.status)
        ).all()
        for status, n in rows:
            against[status] = against.get(status, 0) + n
    resolved, dismissed = moderation.reporter_record(db, u.id)
    return {
        "reports_against_confirmed": against["removed"],
        "reports_against_dismissed": against["dismissed"],
        "reports_against_open": against["open"],
        "reports_filed_resolved": resolved,
        "reports_filed_dismissed": dismissed,
    }


def _user_out(db: Session, u: User) -> s.AdminUserOut:
    st = user_stats(db, u)
    return s.AdminUserOut(
        **_report_history(db, u),
        id=u.id,
        username=u.username,
        email=u.email,
        display_name=u.display_name,
        is_admin=u.is_admin,
        suspended_at=u.suspended_at,
        suspended_reason=u.suspended_reason,
        created_at=u.created_at,
        karma=st["karma"],
        post_count=st["post_count"],
        comment_count=st["comment_count"],
        level=st["level"],
    )


def list_users(db: Session, q: str | None, status: str, limit: int, offset: int) -> list[s.AdminUserOut]:
    stmt = select(User).order_by(User.id.desc())
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(User.username).like(like), func.lower(User.email).like(like)))
    if status == "suspended":
        stmt = stmt.where(User.suspended_at.is_not(None))
    elif status == "admins":
        stmt = stmt.where(User.is_admin.is_(True))
    rows = db.scalars(stmt.limit(max(1, min(limit, 100))).offset(offset))
    return [_user_out(db, u) for u in rows]


def _target(db: Session, actor: User, user_id: int) -> User:
    target = db.get(User, user_id)
    if not target:
        raise NotFound("Usuario no encontrado")
    if target.id == actor.id:
        raise BadRequest("No puedes hacerte esto a ti mismo")
    return target


def suspend(db: Session, actor: User, user_id: int, reason: str) -> s.AdminUserOut:
    target = _target(db, actor, user_id)
    if target.is_admin:
        raise BadRequest("Quita primero el rol de administrador antes de suspender")
    target.suspended_at = utcnow()
    target.suspended_reason = reason.strip()
    sessions.revoke_all(db, target.id)
    audit.record(db, actor, "user.suspend", "user", target.id, f"@{target.username}", target.suspended_reason)
    db.commit()
    return _user_out(db, target)


def unsuspend(db: Session, actor: User, user_id: int) -> s.AdminUserOut:
    target = _target(db, actor, user_id)
    target.suspended_at = None
    target.suspended_reason = None
    audit.record(db, actor, "user.unsuspend", "user", target.id, f"@{target.username}")
    db.commit()
    return _user_out(db, target)


def set_role(db: Session, actor: User, user_id: int, is_admin: bool) -> s.AdminUserOut:
    target = _target(db, actor, user_id)
    if is_admin and target.suspended_at is not None:
        raise BadRequest("No se puede hacer administrador a un usuario suspendido")
    target.is_admin = is_admin
    audit.record(
        db, actor, "user.role", "user", target.id, f"@{target.username}",
        "Ahora es administrador" if is_admin else "Ya no es administrador",
    )
    db.commit()
    return _user_out(db, target)


def audit_entries(db: Session, action: str | None, q: str | None, limit: int, offset: int):
    return [
        s.AuditEntryOut(
            id=e.id,
            actor=actor,
            action=e.action,
            action_label=audit.ACTIONS.get(e.action, e.action),
            target_type=e.target_type,
            target_id=e.target_id,
            target_label=e.target_label,
            detail=e.detail,
            created_at=e.created_at,
        )
        for e, actor in audit.list_entries(db, action, q, limit, offset)
    ]


def _community(db: Session, slug: str) -> Community:
    c = db.scalar(select(Community).where(Community.slug == slug.lower()))
    if not c:
        raise NotFound("Comunidad no encontrada")
    return c


def _community_out(db: Session, c: Community) -> s.AdminCommunityOut:
    members = db.scalar(select(func.count(Membership.id)).where(Membership.community_id == c.id)) or 0
    posts = db.scalar(select(func.count(Post.id)).where(Post.community_id == c.id, Post.deleted.is_(False))) or 0
    mods = list(
        db.scalars(
            select(User.username)
            .join(Membership, Membership.user_id == User.id)
            .where(Membership.community_id == c.id, Membership.role.in_(("moderator", "admin")))
            .order_by(User.username)
        )
    )
    founder = db.scalar(
        select(User.username)
        .join(Membership, Membership.user_id == User.id)
        .where(Membership.community_id == c.id, Membership.role == "admin")
        .order_by(Membership.id)
        .limit(1)
    )
    return s.AdminCommunityOut(
        founder=founder,
        id=c.id, slug=c.slug, name=c.name, kind=c.kind, member_count=members, post_count=posts,
        moderators=mods, archived_at=c.archived_at, created_at=c.created_at,
    )


def list_communities(db: Session, q: str | None, status: str, limit: int, offset: int):
    stmt = select(Community).order_by(Community.name)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(func.lower(Community.name).like(like) | func.lower(Community.slug).like(like))
    if status == "archived":
        stmt = stmt.where(Community.archived_at.is_not(None))
    elif status == "active":
        stmt = stmt.where(Community.archived_at.is_(None))
    rows = db.scalars(stmt.limit(max(1, min(limit, 100))).offset(offset))
    return [_community_out(db, c) for c in rows]


def set_archived(db: Session, actor: User, slug: str, archived: bool) -> s.AdminCommunityOut:
    c = _community(db, slug)
    c.archived_at = utcnow() if archived else None
    audit.record(db, actor, "community.archive" if archived else "community.unarchive", "community", c.id, f"c/{c.slug}")
    db.commit()
    return _community_out(db, c)


def add_moderator(db: Session, actor: User, slug: str, username: str) -> s.AdminCommunityOut:
    c = _community(db, slug)
    target = db.scalar(select(User).where(func.lower(User.username) == username.lower().lstrip("@")))
    if not target:
        raise NotFound("Usuario no encontrado")
    if target.suspended_at is not None:
        raise BadRequest("No se puede nombrar moderador a un usuario suspendido")
    mem = db.scalar(select(Membership).where(Membership.user_id == target.id, Membership.community_id == c.id))
    if mem is None:
        db.add(Membership(user_id=target.id, community_id=c.id, role="moderator"))
    elif mem.role == "member":
        mem.role = "moderator"
    else:
        raise BadRequest("Ya es moderador de esta comunidad")
    audit.record(db, actor, "community.mod_add", "community", c.id, f"c/{c.slug}", f"@{target.username}")
    db.commit()
    return _community_out(db, c)


def remove_moderator(db: Session, actor: User, slug: str, username: str) -> s.AdminCommunityOut:
    c = _community(db, slug)
    target = db.scalar(select(User).where(func.lower(User.username) == username.lower().lstrip("@")))
    mem = target and db.scalar(
        select(Membership).where(Membership.user_id == target.id, Membership.community_id == c.id)
    )
    if not mem or mem.role not in ("moderator", "admin"):
        raise NotFound("Ese usuario no es moderador de la comunidad")
    if mem.role == "admin":
        raise BadRequest("No se puede quitar al fundador de la comunidad")
    mem.role = "member"
    audit.record(db, actor, "community.mod_remove", "community", c.id, f"c/{c.slug}", f"@{target.username}")
    db.commit()
    return _community_out(db, c)
