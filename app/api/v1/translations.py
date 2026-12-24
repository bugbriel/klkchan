from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.rate_limits import by_ip
from app.services import translations

router = APIRouter(prefix="/translations", tags=["traducción"])


class TranslationIn(BaseModel):
    lang: Literal["es", "en"]
    posts: list[int] = Field(default=[], max_length=60)
    comments: list[int] = Field(default=[], max_length=200)


class Translated(BaseModel):
    title: str | None = None
    body: str | None = None


class TranslationOut(BaseModel):
    enabled: bool
    posts: dict[int, Translated] = {}
    comments: dict[int, Translated] = {}


@router.post("", response_model=TranslationOut, dependencies=[Depends(by_ip("translate", 60, 60))])
def translate(data: TranslationIn, db: Session = Depends(get_db)):
    if not translations.enabled():
        return TranslationOut(enabled=False)
    out = TranslationOut(enabled=True)
    for (kind, target_id), row in translations.translate(db, data.lang, data.posts, data.comments).items():
        (out.posts if kind == "post" else out.comments)[target_id] = Translated(title=row.title, body=row.body)
    return out
