from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.common import AuthorOut


class CommentCreate(BaseModel):
    body: str = Field(min_length=1, max_length=10000)
    parent_id: int | None = Field(default=None, ge=1)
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
