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


class ReportResolve(BaseModel):
    action: Literal["remove", "dismiss"]
