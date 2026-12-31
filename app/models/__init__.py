"""Modelos SQLAlchemy, uno por entidad. Importarlos todos aquí asegura que `Base.metadata`
los conozca (lo necesitan `create_all` y Alembic)."""
from app.models.audit import AuditLog
from app.models.comment import Comment
from app.models.community import Community, Membership
from app.models.notification import Notification
from app.models.post_read import PostRead
from app.models.rate_hit import RateHit
from app.models.post import Post, PostTag, Tag
from app.models.report import Report
from app.models.setting import SiteSetting
from app.models.saved import SavedPost
from app.models.translation import Translation
from app.models.message import Message, UserBlock
from app.models.user import User
from app.models.vote import Vote
from app.models.auth import AuthSession, OAuthIdentity, PasswordReset
from app.models.ads import AdsCompany, AdsCampaign, AdsTarget, AdsDelivery, AdsEvent, AdsCharge, AdsCreditGrant

__all__ = [
    "AdsCompany", "AdsCampaign", "AdsTarget", "AdsDelivery", "AdsEvent", "AdsCharge", "AdsCreditGrant",
    "AuditLog",
    "AuthSession",
    "PasswordReset",
    "OAuthIdentity",
    "Comment",
    "Community",
    "Membership",
    "Notification",
    "PostRead",
    "RateHit",
    "Post",
    "PostTag",
    "Report",
    "SiteSetting",
    "SavedPost",
    "Tag",
    "User",
    "Translation",
    "Message", "UserBlock",
    "Vote",
]
