from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

USERNAME_RE = r"^[a-zA-Z0-9_]{3,24}$"
SLUG_RE = r"^[a-z0-9-]{3,40}$"


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- Auth / usuarios ----------
class UserCreate(BaseModel):
    username: str = Field(pattern=USERNAME_RE)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class UserUpdate(BaseModel):
    display_name: str | None = Field(default=None, max_length=50)
    bio: str | None = Field(default=None, max_length=300)
    avatar_url: str | None = Field(default=None, max_length=500)


class UserOut(ORM):
    id: int
    username: str
    display_name: str | None = None
    bio: str | None = None
    avatar_url: str | None = None
    created_at: datetime


class UserProfile(UserOut):
    karma: int = 0
    post_count: int = 0
    comment_count: int = 0
    level: str = "Novato"
    badges: list[str] = []


class UserMe(UserProfile):
    email: str
    is_admin: bool = False


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


# ---------- Comunidades ----------
class CommunityCreate(BaseModel):
    slug: str = Field(pattern=SLUG_RE)
    name: str = Field(min_length=3, max_length=60)
    description: str = Field(default="", max_length=500)
    kind: Literal["tema", "provincia", "municipio", "diaspora"] = "tema"
    allow_anonymous: bool = True


class CommunityOut(ORM):
    id: int
    slug: str
    name: str
    description: str
    kind: str
    allow_anonymous: bool
    member_count: int = 0
    is_member: bool = False


# ---------- Publicaciones ----------
class PostCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    body: str = Field(default="", max_length=20000)
    url: str | None = Field(default=None, max_length=1000)
    image_url: str | None = Field(default=None, max_length=1000)
    is_anonymous: bool = False

    @field_validator("url", "image_url")
    @classmethod
    def _http_only(cls, v: str | None) -> str | None:
        if v and not v.lower().startswith(("http://", "https://")):
            raise ValueError("Solo se permiten enlaces http(s)")
        return v


class AuthorOut(BaseModel):
    """Autor visible. Si la publicación es anónima solo se muestra el seudónimo."""

    username: str
    display_name: str | None = None
    avatar_url: str | None = None
    anonymous: bool = False


class PostOut(BaseModel):
    id: int
    community: str
    title: str
    body: str
    kind: str
    url: str | None
    image_url: str | None
    author: AuthorOut
    score: int
    comment_count: int
    my_vote: int = 0
    tags: list[str] = []
    created_at: datetime
    edited: bool = False


class PostUpdate(BaseModel):
    """Solo se puede cambiar el texto; el autor y el modo anónimo no se modifican."""

    title: str | None = Field(default=None, min_length=3, max_length=200)
    body: str | None = Field(default=None, max_length=20000)


# ---------- Comentarios ----------
class CommentCreate(BaseModel):
    body: str = Field(min_length=1, max_length=10000)
    parent_id: int | None = None
    is_anonymous: bool = False


class CommentUpdate(BaseModel):
    body: str = Field(min_length=1, max_length=10000)


class CommentOut(BaseModel):
    id: int
    post_id: int
    parent_id: int | None
    body: str
    author: AuthorOut
    score: int
    my_vote: int = 0
    created_at: datetime
    edited: bool = False
    replies: list[CommentOut] = []


class VoteIn(BaseModel):
    value: Literal[-1, 0, 1]


class VoteOut(BaseModel):
    score: int
    my_vote: int


class NotificationOut(ORM):
    id: int
    kind: str
    post_id: int
    comment_id: int | None
    read: bool
    created_at: datetime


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


class UploadOut(BaseModel):
    url: str


class TrendingTag(BaseModel):
    name: str
    posts: int


class TrendingCommunity(BaseModel):
    slug: str
    name: str
    posts_24h: int
