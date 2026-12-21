from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import ORM

SLUG_RE = r"^[a-z0-9-]{3,40}$"


class CommunityCreate(BaseModel):
    slug: str = Field(pattern=SLUG_RE)
    name: str = Field(min_length=3, max_length=60)
    description: str = Field(default="", max_length=500)
    kind: Literal["tema", "provincia", "municipio", "diaspora"] = "tema"
    allow_anonymous: bool = True


class CommunityUpdate(BaseModel):
    """Solo el fundador (o un admin del sitio) puede cambiar esto. Un moderador no."""

    description: str | None = Field(default=None, max_length=500)
    rules: list[str] | None = Field(default=None, max_length=15)
    allow_anonymous: bool | None = None


class TeamMember(BaseModel):
    username: str
    role: str  # moderator | admin (fundador)


class CommunityTeam(BaseModel):
    members: list[TeamMember]
    can_manage: bool


class CommunityOut(ORM):
    id: int
    slug: str
    name: str
    description: str
    kind: str
    allow_anonymous: bool
    rules: list[str] = []
    can_moderate: bool = False
    can_manage: bool = False
    member_count: int = 0
    is_member: bool = False
    archived: bool = False
