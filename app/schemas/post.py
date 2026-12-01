from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import AuthorOut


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


class PostUpdate(BaseModel):
    """Solo se puede cambiar el texto; el autor y el modo anónimo no se modifican."""

    title: str | None = Field(default=None, min_length=3, max_length=200)
    body: str | None = Field(default=None, max_length=20000)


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
