"""Panel de administración del sitio (solo administradores globales)."""
from datetime import timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app import schemas as s
from app.core.clock import utcnow
from app.core.errors import BadRequest, Forbidden, NotFound
from app.services import audit, sessions
from app.services.reputation import user_stats
from app.models import AdsCampaign, Comment, Community, Post, Report, User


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


def _user_out(db: Session, u: User) -> s.AdminUserOut:
    st = user_stats(db, u)
    return s.AdminUserOut(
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
