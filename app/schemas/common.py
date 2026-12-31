from datetime import datetime, timezone
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict


def _as_utc(value: datetime) -> datetime:
    # SQLite devuelve fechas sin zona (guardadas en UTC); Postgres, en la zona de la sesión.
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


# Toda fecha que devuelve la API debe usar este tipo: siempre sale con su desfase UTC.
UtcDatetime = Annotated[datetime, AfterValidator(_as_utc)]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class AuthorOut(BaseModel):
    """Autor visible. Si el contenido es anónimo solo se muestra el seudónimo."""

    username: str
    display_name: str | None = None
    avatar_url: str | None = None
    anonymous: bool = False
    removed: bool = False  # la cuenta se eliminó
    # Insignias públicas. Un autor anónimo nunca las lleva: lo delatarían.
    is_verified: bool = False
    role: Literal["admin", "mod"] | None = None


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
