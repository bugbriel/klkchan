from pydantic import BaseModel, Field

from app.schemas.common import UtcDatetime


class DayCount(BaseModel):
    day: str
    users: int
    posts: int
    comments: int


class AdminOverview(BaseModel):
    users: int
    users_7d: int
    communities: int
    posts: int
    posts_24h: int
    comments: int
    comments_24h: int
    open_reports: int
    pending_campaigns: int
    last_7_days: list[DayCount]


class AdminUserOut(BaseModel):
    id: int
    username: str
    email: str
    display_name: str | None = None
    is_admin: bool
    is_verified: bool = False
    suspended_at: UtcDatetime | None = None
    suspended_reason: str | None = None
    created_at: UtcDatetime
    karma: int = 0
    post_count: int = 0
    comment_count: int = 0
    level: str = "Novato"
    # Antecedentes de denuncias (solo los ve un administrador del sitio)
    reports_against_confirmed: int = 0
    reports_against_dismissed: int = 0
    reports_against_open: int = 0
    reports_filed_resolved: int = 0
    reports_filed_dismissed: int = 0


class SuspendIn(BaseModel):
    reason: str = Field(min_length=3, max_length=200)


class RoleIn(BaseModel):
    is_admin: bool


class VerifyIn(BaseModel):
    verified: bool


class AuditEntryOut(BaseModel):
    id: int
    actor: str | None = None
    action: str
    action_label: str
    target_type: str
    target_id: int | None = None
    target_label: str = ""
    detail: str = ""
    created_at: UtcDatetime


class AdminCommunityOut(BaseModel):
    id: int
    slug: str
    name: str
    kind: str
    member_count: int = 0
    post_count: int = 0
    moderators: list[str] = []
    founder: str | None = None
    archived_at: UtcDatetime | None = None
    created_at: UtcDatetime


class ModeratorIn(BaseModel):
    username: str = Field(min_length=1, max_length=25)


class AdminContentOut(BaseModel):
    kind: str  # post | comment
    id: int
    post_id: int
    community: str
    author: str | None = None  # None si es anónimo: el panel no revela autores anónimos
    is_anonymous: bool = False
    text: str
    deleted: bool
    restorable: bool = False  # solo si lo eliminó el personal; lo que borró su autor no se restaura
    reports: int = 0
    created_at: UtcDatetime


class ContentActionIn(BaseModel):
    reason: str = Field(default="", max_length=200)
