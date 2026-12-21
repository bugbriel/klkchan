from datetime import datetime

from pydantic import BaseModel, Field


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
    suspended_at: datetime | None = None
    suspended_reason: str | None = None
    created_at: datetime
    karma: int = 0
    post_count: int = 0
    comment_count: int = 0
    level: str = "Novato"


class SuspendIn(BaseModel):
    reason: str = Field(min_length=3, max_length=200)


class RoleIn(BaseModel):
    is_admin: bool
