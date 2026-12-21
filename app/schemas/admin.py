from pydantic import BaseModel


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
