from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import ORM


class ReportCreate(BaseModel):
    reason: str = Field(min_length=3, max_length=300)


class ReportOut(ORM):
    id: int
    target_type: str
    target_id: int
    reason: str
    status: str
    created_at: datetime


class ModReportOut(ReportOut):
    """Denuncia con contexto para la cola de moderación. No expone al denunciante."""

    community: str
    post_id: int | None = None
    excerpt: str = ""
    target_deleted: bool = False
    report_count: int = 1
    reasons: list[str] = []  # motivos distintos (hasta 5)
    reporters: int = 1  # personas distintas que denunciaron (nunca se dice quiénes)
    unreliable_reporters: int = 0  # de ellas, cuántas suelen denunciar en falso


class ModStats(BaseModel):
    open: int
    removed: int
    dismissed: int
    communities: list[str]


class ReportResolve(BaseModel):
    action: Literal["remove", "dismiss"]
