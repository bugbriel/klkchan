"""Registro de auditoría. `record` NO confirma la transacción: la acción y su registro se
guardan juntos con el `commit` de quien lo llama (o ninguno de los dos)."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AuditLog, User

ACTIONS = {
    "user.delete_self": "Eliminó su propia cuenta",
    "user.suspend": "Suspendió a un usuario",
    "user.unsuspend": "Levantó una suspensión",
    "user.role": "Cambió un rol",
    "user.verify": "Cambió una verificación",
    "post.pin": "Fijó una publicación",
    "post.spoiler": "Marcó una publicación como spoiler",
    "post.unspoiler": "Quitó la etiqueta de spoiler",
    "post.unpin": "Desfijó una publicación",
    "report.remove": "Eliminó contenido denunciado",
    "report.close": "Cerró una denuncia de contenido ya borrado",
    "report.dismiss": "Descartó una denuncia",
    "settings.update": "Cambió los ajustes del sitio",
    "content.remove": "Eliminó contenido",
    "content.restore": "Restauró contenido",
    "community.edit": "Editó una comunidad",
    "community.archive": "Archivó una comunidad",
    "community.unarchive": "Reactivó una comunidad",
    "community.mod_add": "Nombró a un moderador",
    "community.mod_remove": "Quitó a un moderador",
    "ads.approve": "Aprobó una campaña",
    "ads.reject": "Rechazó una campaña",
    "ads.credit": "Recargó créditos de prueba",
}


def record(
    db: Session,
    actor: User,
    action: str,
    target_type: str,
    target_id: int | None = None,
    label: str = "",
    detail: str = "",
) -> None:
    db.add(
        AuditLog(
            actor_id=actor.id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            target_label=label[:120],
            detail=detail[:300],
        )
    )


def list_entries(db: Session, action: str | None, q: str | None, limit: int, offset: int):
    stmt = (
        select(AuditLog, User.username)
        .outerjoin(User, User.id == AuditLog.actor_id)
        .order_by(AuditLog.id.desc())
    )
    if action:
        stmt = stmt.where(AuditLog.action == action)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(
            AuditLog.target_label.ilike(like) | AuditLog.detail.ilike(like) | User.username.ilike(like)
        )
    return db.execute(stmt.limit(max(1, min(limit, 100))).offset(offset)).all()
