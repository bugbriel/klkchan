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


class CommunityOut(ORM):
    id: int
    slug: str
    name: str
    description: str
    kind: str
    allow_anonymous: bool
    member_count: int = 0
    is_member: bool = False
    archived: bool = False
