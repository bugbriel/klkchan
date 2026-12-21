"""Estado de las denuncias. Aparte para que posts, comentarios y moderación puedan usarlo sin ciclos."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Report


def close_open_reports(db: Session, kind: str, target_id: int, status: str) -> None:
    """Cierra todas las denuncias abiertas de un contenido. No hace `commit`."""
    for r in db.scalars(
        select(Report).where(Report.target_type == kind, Report.target_id == target_id, Report.status == "open")
    ):
        r.status = status
