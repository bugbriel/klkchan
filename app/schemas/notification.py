from app.schemas.common import ORM, UtcDatetime


class NotificationOut(ORM):
    id: int
    kind: str
    post_id: int
    comment_id: int | None
    read: bool
    created_at: UtcDatetime
    post_title: str = ""
    excerpt: str = ""
