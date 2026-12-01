from datetime import datetime

from app.schemas.common import ORM


class NotificationOut(ORM):
    id: int
    kind: str
    post_id: int
    comment_id: int | None
    read: bool
    created_at: datetime
