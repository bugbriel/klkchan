from __future__ import annotations

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import AuthorOut, UtcDatetime


class CommentCreate(BaseModel):
    body: str = Field(min_length=1, max_length=10000)
    parent_id: int | None = Field(default=None, ge=1)
    is_anonymous: bool = False


class CommentUpdate(BaseModel):
    body: str = Field(min_length=1, max_length=10000)

    @field_validator("body")
    @classmethod
    def _not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("El comentario no puede quedar vacío")
        return v


class CommentOut(BaseModel):
    id: int
    post_id: int
    parent_id: int | None
    body: str
    author: AuthorOut
    score: int
    my_vote: int = 0
    created_at: UtcDatetime
    edited: bool = False
    deleted: bool = False
    is_mine: bool = False
    can_delete: bool = False
    replies: list[CommentOut] = []
