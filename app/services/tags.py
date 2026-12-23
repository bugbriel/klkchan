import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.text import hide_spoilers
from app.models import Post, Tag

HASHTAG_RE = re.compile(r"(?<!\w)#([\wáéíóúñÁÉÍÓÚÑ]{2,50})")


def extract_tags(text: str) -> set[str]:
    return {t.lower()[:50] for t in HASHTAG_RE.findall(text)}


def sync_tags(db: Session, post: Post) -> None:
    """Recalcula las etiquetas de la publicación a partir de su título y cuerpo."""
    names = extract_tags(f"{post.title} {hide_spoilers(post.body)}")
    post.tags = []
    for name in names:
        tag = db.scalar(select(Tag).where(Tag.name == name))
        if tag is None:
            tag = Tag(name=name)
            db.add(tag)
        post.tags.append(tag)
