"""Esquemas Pydantic (entrada y salida de la API), agrupados por dominio."""
from app.schemas.chat import ChatUserOut, ConversationOut, MessageIn, MessageOut, ThreadOut
from app.schemas.comment import CommentCreate, CommentOut, CommentUpdate
from app.schemas.common import (
    AuthorOut,
    TrendingCommunity,
    TrendingTag,
    UploadOut,
    VoteIn,
    VoteOut,
)
from app.schemas.settings import SitePublic, SiteSettings
from app.schemas.community import CommunityCreate, CommunityOut, CommunityTeam, CommunityUpdate, TeamMember
from app.schemas.admin import AdminOverview, AdminCommunityOut, AdminContentOut, ContentActionIn, AdminUserOut, AuditEntryOut, ModeratorIn, DayCount, RoleIn, VerifyIn, SuspendIn
from app.schemas.moderation import ModReportOut, ModStats, ReportCreate, ReportOut, ReportResolve
from app.schemas.notification import NotificationOut
from app.schemas.post import PostCreate, PostOut, PostUpdate
from app.schemas.user import (
    AccountDelete,
    Token,
    UserCreate,
    UserMe,
    UserOut,
    UserProfile,
    UserUpdate,
)

__all__ = [
    "ChatUserOut", "ConversationOut", "MessageIn", "MessageOut", "ThreadOut",
    "AuthorOut",
    "CommentCreate",
    "CommentOut",
    "CommentUpdate",
    "SitePublic",
    "SiteSettings",
    "CommunityCreate",
    "CommunityTeam",
    "CommunityUpdate",
    "TeamMember",
    "ModeratorIn",
    "CommunityOut",
    "NotificationOut",
    "PostCreate",
    "PostOut",
    "PostUpdate",
    "ReportCreate",
    "ReportOut",
    "ReportResolve",
    "AccountDelete",
    "Token",
    "TrendingCommunity",
    "TrendingTag",
    "UploadOut",
    "UserCreate",
    "UserMe",
    "UserOut",
    "UserProfile",
    "UserUpdate",
    "VoteIn",
    "VoteOut",
]
