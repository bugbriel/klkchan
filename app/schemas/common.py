from typing import Literal

from pydantic import BaseModel, ConfigDict


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class AuthorOut(BaseModel):
    """Autor visible. Si el contenido es anónimo solo se muestra el seudónimo."""

    username: str
    display_name: str | None = None
    avatar_url: str | None = None
    anonymous: bool = False


class VoteIn(BaseModel):
    value: Literal[-1, 0, 1]


class VoteOut(BaseModel):
    score: int
    my_vote: int


class UploadOut(BaseModel):
    url: str


class TrendingTag(BaseModel):
    name: str
    posts: int


class TrendingCommunity(BaseModel):
    slug: str
    name: str
    posts_24h: int
