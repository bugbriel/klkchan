from __future__ import annotations

from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.common import AuthorOut, UtcDatetime


class CommentCreate(BaseModel):
    body: str = Field(default="", max_length=10000)
    parent_id: int | None = Field(default=None, ge=1)
    is_anonymous: bool = False
    image_url: str | None = Field(default=None, max_length=1000)
    image_spoiler: bool = False  # tapar la imagen hasta que alguien quiera verla

    @model_validator(mode="after")
    def _has_something(self):
        if not self.body.strip() and not self.image_url:
            raise ValueError("Escribe algo o adjunta una imagen")
        return self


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
    image_url: str | None = None
    image_spoiler: bool = False
    author: AuthorOut
    score: int
    my_vote: int = 0
    created_at: UtcDatetime
    edited: bool = False
    deleted: bool = False
    is_mine: bool = False
    can_delete: bool = False
    replies: list[CommentOut] = []
    hidden_replies: int = 0  # respuestas del hilo que no viajaron (solo en el primer nivel)
