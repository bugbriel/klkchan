"""Modelos SQLAlchemy, uno por entidad. Importarlos todos aquí asegura que `Base.metadata`
los conozca (lo necesitan `create_all` y Alembic)."""
from app.models.comment import Comment
from app.models.community import Community, Membership
from app.models.notification import Notification
from app.models.post import Post, PostTag, Tag
from app.models.report import Report
from app.models.session import UserSession
from app.models.user import User
from app.models.vote import Vote

__all__ = [
    "Comment",
    "Community",
    "Membership",
    "Notification",
    "Post",
    "PostTag",
    "Report",
    "Tag",
    "User",
    "UserSession",
    "Vote",
]
