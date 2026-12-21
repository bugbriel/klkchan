"""Ajustes del sitio. Lo que no esté guardado usa el valor por defecto del esquema."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import Forbidden
from app.models import SiteSetting, User
from app.schemas.settings import SiteSettings
from app.services import audit

LABELS = {
    "announcement": "aviso",
    "registrations_open": "registro",
    "read_only": "solo lectura",
    "report_daily_limit": "límite diario de denuncias",
    "report_flag_min": "mínimo para marcar",
    "report_flag_percent": "% para marcar",
    "report_block_min": "mínimo para bloquear",
    "report_block_percent": "% para bloquear",
}


def get(db: Session) -> SiteSettings:
    stored = {r.key: r.value for r in db.scalars(select(SiteSetting))}
    return SiteSettings(**{k: v for k, v in stored.items() if k in SiteSettings.model_fields})


def update(db: Session, actor: User, data: SiteSettings) -> SiteSettings:
    data.announcement = data.announcement.strip()
    current = get(db).model_dump()
    changed = {k: v for k, v in data.model_dump().items() if current[k] != v}
    for key, value in changed.items():
        row = db.get(SiteSetting, key)
        if row:
            row.value = str(value)
        else:
            db.add(SiteSetting(key=key, value=str(value)))
    if changed:
        audit.record(db, actor, "settings.update", "site", None, "Ajustes del sitio",
                     "Cambió: " + ", ".join(LABELS[k] for k in changed))
        db.commit()
    return get(db)


def ensure_can_write(db: Session, user: User) -> None:
    if not user.is_admin and get(db).read_only:
        raise Forbidden("El sitio está en modo solo lectura por ahora")
