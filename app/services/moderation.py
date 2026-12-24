from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.text import plain_title
from app.core.clock import utcnow
from app.core.errors import BadRequest, Conflict, Forbidden, NotFound
from app import schemas as sch
from app.models import Comment, Community, Membership, Post, Report, User
from app.services.comments import get_comment
from app.services import audit, site_settings
from app.services.communities import can_moderate, get_by_slug
from app.services.posts import get_post
from app.services.comment_state import set_comment_deleted


# Freno a las denuncias falsas. Los moderadores nunca ven quién denuncia, así que la
# confianza se calcula aquí y solo se muestra de forma agregada.
# Los umbrales se cambian desde el panel (Ajustes); ver app/schemas/settings.py.
WINDOW = timedelta(days=30)


def reporter_record(db: Session, user_id: int) -> tuple[int, int]:
    """(denuncias ya resueltas, de ellas descartadas) del usuario en los últimos 30 días."""
    rows = dict(
        db.execute(
            select(Report.status, func.count(Report.id))
            .where(Report.reporter_id == user_id, Report.status != "open", Report.created_at >= utcnow() - WINDOW)
            .group_by(Report.status)
        ).all()
    )
    dismissed = rows.get("dismissed", 0)
    return dismissed + rows.get("removed", 0), dismissed


def _percent_at_least(resolved: int, dismissed: int, minimum: int, percent: int) -> bool:
    return resolved >= minimum and dismissed * 100 >= percent * resolved


def is_unreliable(db: Session, user_id: int) -> bool:
    cfg = site_settings.get(db)
    return _percent_at_least(*reporter_record(db, user_id), cfg.report_flag_min, cfg.report_flag_percent)


def _create_report(
    db: Session, user: User, target_type: str, target_id: int, community_id: int, reason: str
) -> Report:
    target = db.get(Post if target_type == "post" else Comment, target_id)
    if target is None or target.deleted:
        raise BadRequest("Ese contenido ya no existe")
    if target.author_id == user.id:
        raise BadRequest("No puedes denunciar tu propio contenido")
    resolved, dismissed = reporter_record(db, user.id)
    cfg = site_settings.get(db)
    if _percent_at_least(resolved, dismissed, cfg.report_block_min, cfg.report_block_percent):
        raise Forbidden("Tus denuncias recientes fueron descartadas casi todas; por ahora no puedes denunciar")
    today = db.scalar(
        select(func.count(Report.id)).where(Report.reporter_id == user.id, Report.created_at >= utcnow() - timedelta(days=1))
    )
    if (today or 0) >= cfg.report_daily_limit:
        raise Conflict("Llegaste al límite de denuncias de hoy; inténtalo mañana")
    dup = db.scalar(
        select(Report.id).where(
            Report.reporter_id == user.id,
            Report.target_type == target_type,
            Report.target_id == target_id,
        )
    )
    if dup:
        raise Conflict("Ya denunciaste esto")
    r = Report(
        reporter_id=user.id,
        community_id=community_id,
        target_type=target_type,
        target_id=target_id,
        reason=reason,
    )
    db.add(r)
    db.commit()
    return r


def report_post(db: Session, user: User, post_id: int, reason: str) -> Report:
    post = get_post(db, post_id)
    return _create_report(db, user, "post", post.id, post.community_id, reason)


def report_comment(db: Session, user: User, comment_id: int, reason: str) -> Report:
    comment = get_comment(db, comment_id)
    post = get_post(db, comment.post_id)
    return _create_report(db, user, "comment", comment.id, post.community_id, reason)


def list_reports(db: Session, user: User, slug: str, status: str = "open") -> list[Report]:
    """Solo moderadores. No se expone quién denunció."""
    c = get_by_slug(db, slug)
    if not can_moderate(db, user, c.id):
        raise Forbidden("Solo moderadores")
    return list(
        db.scalars(
            select(Report)
            .where(Report.community_id == c.id, Report.status == status)
            .order_by(Report.id.desc())
        )
    )


def resolve_report(db: Session, user: User, report_id: int, action: str) -> Report:
    r = db.get(Report, report_id)
    if not r:
        raise NotFound("Denuncia no encontrada")
    if not can_moderate(db, user, r.community_id):
        raise Forbidden("Solo moderadores")
    if r.status != "open":
        raise Conflict("Esta denuncia ya fue resuelta")
    removed_now = False
    if action == "remove":
        target = db.get(Post if r.target_type == "post" else Comment, r.target_id)
        if target and not target.deleted:
            if r.target_type == "post":
                target.deleted = True
            else:
                set_comment_deleted(db, target, True)
            removed_now = True
        r.status = "removed"
    else:
        r.status = "dismissed"
    # Resolver el contenido resuelve todas sus denuncias abiertas, no solo la que se vio.
    for other in db.scalars(
        select(Report).where(
            Report.target_type == r.target_type,
            Report.target_id == r.target_id,
            Report.status == "open",
            Report.id != r.id,
        )
    ):
        other.status = r.status
    slug = db.scalar(select(Community.slug).where(Community.id == r.community_id)) or ""
    if action != "remove":
        entry = "report.dismiss"
    else:
        entry = "report.remove" if removed_now else "report.close"
    audit.record(db, user, entry, r.target_type, r.target_id, f"c/{slug} · {r.target_type} #{r.target_id}", r.reason)
    db.commit()
    return r


def moderated_community_ids(db: Session, user: User) -> list[int]:
    """Comunidades que el usuario puede moderar (un administrador del sitio, todas)."""
    if user.is_admin:
        return list(db.scalars(select(Community.id)))
    return list(
        db.scalars(
            select(Membership.community_id).where(
                Membership.user_id == user.id, Membership.role.in_(("moderator", "admin"))
            )
        )
    )


def _context(db: Session, r: Report, slug: str) -> sch.ModReportOut:
    post_id = None
    excerpt = ""
    deleted = False
    if r.target_type == "post":
        t = db.get(Post, r.target_id)
        if t:
            post_id, deleted = t.id, t.deleted
            excerpt = plain_title(t.title) if not t.deleted else "[eliminado]"
    else:
        t = db.get(Comment, r.target_id)
        if t:
            post_id, deleted = t.post_id, t.deleted
            excerpt = (t.body[:200] or "[imagen]") if not t.deleted else "[eliminado]"
    count = db.scalar(
        select(func.count(Report.id)).where(
            Report.target_type == r.target_type, Report.target_id == r.target_id, Report.status == r.status
        )
    ) or 1
    reporter_ids = list(
        db.scalars(
            select(Report.reporter_id)
            .where(Report.target_type == r.target_type, Report.target_id == r.target_id, Report.status == r.status)
            .distinct()
        )
    )
    reasons = list(
        db.scalars(
            select(Report.reason)
            .where(Report.target_type == r.target_type, Report.target_id == r.target_id, Report.status == r.status)
            .order_by(Report.id.desc())
        )
    )
    return sch.ModReportOut(
        reasons=list(dict.fromkeys(reasons))[:5],
        reporters=len(reporter_ids),
        unreliable_reporters=sum(1 for uid in reporter_ids if is_unreliable(db, uid)),
        id=r.id,
        target_type=r.target_type,
        target_id=r.target_id,
        reason=r.reason,
        status=r.status,
        created_at=r.created_at,
        community=slug,
        post_id=post_id,
        excerpt=excerpt,
        target_deleted=deleted,
        report_count=count,
    )


def queue(db: Session, user: User, status: str = "open", limit: int = 50, offset: int = 0, community: str | None = None):
    """Cola de moderación: denuncias de todas las comunidades que modera `user`."""
    ids = moderated_community_ids(db, user)
    if not ids:
        if user.is_admin:
            return []
        raise Forbidden("Solo moderadores")
    if community:
        cid = get_by_slug(db, community).id
        if cid not in ids:
            raise Forbidden("No moderas esa comunidad")
        ids = [cid]
    # Una fila por contenido denunciado (la denuncia más reciente), con el conteo total.
    latest = (
        select(func.max(Report.id))
        .where(Report.community_id.in_(ids), Report.status == status)
        .group_by(Report.target_type, Report.target_id)
    )
    rows = db.execute(
        select(Report, Community.slug)
        .join(Community, Community.id == Report.community_id)
        .where(Report.id.in_(latest))
        .order_by(Report.id.desc())
        .limit(max(1, min(limit, 100)))
        .offset(offset)
    ).all()
    return [_context(db, r, slug) for r, slug in rows]


def stats(db: Session, user: User) -> sch.ModStats:
    ids = moderated_community_ids(db, user)
    if not ids and not user.is_admin:
        raise Forbidden("Solo moderadores")
    # Se cuenta contenido denunciado, no denuncias: así coincide con las filas de la cola.
    per_target = (
        select(Report.status.label("status"))
        .where(Report.community_id.in_(ids))
        .group_by(Report.status, Report.target_type, Report.target_id)
        .subquery()
    )
    counts = dict(
        db.execute(select(per_target.c.status, func.count()).group_by(per_target.c.status)).all()
    )
    slugs = list(db.scalars(select(Community.slug).where(Community.id.in_(ids)).order_by(Community.slug)))
    return sch.ModStats(
        open=counts.get("open", 0),
        removed=counts.get("removed", 0),
        dismissed=counts.get("dismissed", 0),
        communities=slugs,
    )
