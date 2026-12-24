"""Borra imágenes que su autor quitó, si ya nada más las necesita."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import AdsCampaign, Comment, Post, Report, User
from app.services import uploads


def reported(db: Session, target_id: int, kind: str = "post") -> bool:
    return bool(db.scalar(select(func.count(Report.id)).where(Report.target_type == kind, Report.target_id == target_id)))


def releasable(db: Session, post_id: int, url: str | None) -> bool:
    """¿Se puede borrar la imagen que tenía esta publicación?"""
    if not url or not uploads.is_own_upload(url):
        return False
    # Con denuncias, los moderadores necesitan seguir viéndola.
    if reported(db, post_id):
        return False
    others = (
        select(func.count(Post.id)).where(Post.image_url == url, Post.id != post_id),
        select(func.count(Comment.id)).where(Comment.image_url == url),
        select(func.count(User.id)).where(User.avatar_url == url),
        select(func.count(AdsCampaign.id)).where(AdsCampaign.image_url == url),
    )
    return not any(db.scalar(query) for query in others)


def unused(db: Session, url: str) -> bool:
    """Una foto de perfil reemplazada se borra solo si nada más la muestra."""
    queries = (
        select(func.count(Post.id)).where(Post.image_url == url),
        select(func.count(Comment.id)).where(Comment.image_url == url),
        select(func.count(User.id)).where(User.avatar_url == url),
        select(func.count(AdsCampaign.id)).where(AdsCampaign.image_url == url),
    )
    return uploads.is_own_upload(url) and not any(db.scalar(query) for query in queries)
