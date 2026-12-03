"""Esquemas Pydantic (entrada y salida de la API), agrupados por dominio."""
from app.schemas.comment import CommentCreate, CommentOut, CommentUpdate
from app.schemas.common import (
    AuthorOut,
    TrendingCommunity,
    TrendingTag,
    UploadOut,
    VoteIn,
    VoteOut,
)
from app.schemas.community import CommunityCreate, CommunityOut
from app.schemas.moderation import ReportCreate, ReportOut, ReportResolve
from app.schemas.notification import NotificationOut
from app.schemas.post import PostCreate, PostOut, PostUpdate
from app.schemas.user import (
    PasswordChange,
    RefreshIn,
    Token,
    UserCreate,
    UserMe,
    UserOut,
    UserProfile,
    UserUpdate,
)

__all__ = [
    "AuthorOut",
    "CommentCreate",
    "CommentOut",
    "CommentUpdate",
    "CommunityCreate",
    "CommunityOut",
    "NotificationOut",
    "PostCreate",
    "PostOut",
    "PostUpdate",
    "ReportCreate",
    "ReportOut",
    "ReportResolve",
    "PasswordChange",
    "RefreshIn",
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
