import re
from pydantic import BaseModel, Field, field_validator

from app.schemas.common import AuthorOut, UtcDatetime

# Imágenes subidas a este servidor: /media/<nombre>.<ext> (el nombre lo genera el backend).
MEDIA_RE = re.compile(r"^/media/[A-Za-z0-9-]+\.(png|jpg|jpeg|gif|webp)$")


def _is_http(v: str) -> bool:
    return v.lower().startswith(("http://", "https://"))


def _one_line(v):
    return " ".join(v.split()) if isinstance(v, str) else v


class PostCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    body: str = Field(default="", max_length=20000)
    url: str | None = Field(default=None, max_length=1000)
    image_url: str | None = Field(default=None, max_length=1000)
    is_anonymous: bool = False
    is_spoiler: bool = False

    _title = field_validator("title", mode="before")(_one_line)

    @field_validator("url")
    @classmethod
    def _url_http_only(cls, v: str | None) -> str | None:
        if v and not _is_http(v):
            raise ValueError("Solo se permiten enlaces http(s)")
        return v

    @field_validator("image_url")
    @classmethod
    def _image_http_or_media(cls, v: str | None) -> str | None:
        if v and not (_is_http(v) or MEDIA_RE.fullmatch(v)):
            raise ValueError("Imagen no válida: usa un enlace http(s) o sube un archivo")
        return v


class PostUpdate(BaseModel):
    """Solo se puede cambiar el texto; el autor y el modo anónimo no se modifican."""

    title: str | None = Field(default=None, min_length=3, max_length=200)
    body: str | None = Field(default=None, max_length=20000)
    is_spoiler: bool | None = None

    _title = field_validator("title", mode="before")(_one_line)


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
    saved: bool = False
    tags: list[str] = []
    created_at: UtcDatetime
    deleted: bool = False
    is_mine: bool = False  # solo lo ve el propio autor: no revela quién publicó en anónimo
    can_delete: bool = False
    edited: bool = False
    is_spoiler: bool = False
    pinned: bool = False
    can_pin: bool = False







