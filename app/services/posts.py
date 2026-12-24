from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.text import plain_title
from app.core.clock import utcnow
from app.core.errors import BadRequest, Forbidden, NotFound
from app.models import Community, Post, User
from app.schemas.post import PostCreate, PostUpdate
from app.services import audit, image_cleanup, site_settings, translations, uploads
from app.services.report_state import close_open_reports
from app.services.communities import can_moderate
from app.services.mentions import notify_mentions
from app.services.tags import sync_tags
from app.services.votes import apply_vote


def get_post(db: Session, post_id: int) -> Post:
    p = db.get(Post, post_id)
    if not p:
        raise NotFound("Publicación no encontrada")
    return p


def create_post(db: Session, user: User, community: Community, data: PostCreate) -> Post:
    site_settings.ensure_can_write(db, user)
    if community.archived_at is not None:
        raise BadRequest("Esta comunidad está archivada y ya no admite publicaciones")
    if data.is_anonymous and not community.allow_anonymous:
        raise BadRequest("Esta comunidad no permite publicaciones anónimas")
    kind = "image" if data.image_url else "link" if data.url else "text"
    post = Post(
        community_id=community.id,
        author_id=user.id,
        title=data.title,
        body=data.body,
        kind=kind,
        url=data.url,
        image_url=data.image_url,
        is_anonymous=data.is_anonymous,
        is_spoiler=data.is_spoiler,
    )
    db.add(post)
    db.flush()
    sync_tags(db, post)
    notify_mentions(db, user, post.body, post.id, None)
    db.commit()
    return post


def edit_post(db: Session, user: User, post_id: int, data: PostUpdate) -> Post:
    """Solo el autor puede editar (ni siquiera un moderador: puede eliminar, no reescribir)."""
    p = get_post(db, post_id)
    if p.deleted:
        raise BadRequest("La publicación fue eliminada")
    if p.author_id != user.id:
        raise Forbidden("Solo el autor puede editar")
    site_settings.ensure_can_write(db, user)
    if p.community.archived_at is not None:
        raise BadRequest("Esta comunidad está archivada y ya no admite cambios")
    changes = data.model_dump(exclude_unset=True, exclude_none=True)
    if not changes:
        raise BadRequest("Nada que cambiar")
    old_image = p.image_url
    for field, value in changes.items():
        setattr(p, field, value)
    p.edited_at = utcnow()
    sync_tags(db, p)
    release = old_image != p.image_url and image_cleanup.releasable(db, p.id, old_image)
    db.commit()
    if release:
        uploads.delete_image(old_image)
    return p


MAX_PINNED = 2


def set_pinned(db: Session, user: User, post_id: int, pinned: bool) -> Post:
    p = get_post(db, post_id)
    if not can_moderate(db, user, p.community_id):
        raise Forbidden("Solo los moderadores pueden fijar publicaciones")
    if p.deleted:
        raise BadRequest("La publicación fue eliminada")
    if bool(p.pinned_at) == pinned:
        return p
    if pinned:
        count = db.scalar(select(func.count(Post.id)).where(
            Post.community_id == p.community_id, Post.pinned_at.is_not(None), Post.deleted.is_(False)
        ))
        if count >= MAX_PINNED:
            raise BadRequest(f"Solo se pueden fijar {MAX_PINNED} publicaciones por comunidad. Desfija otra primero.")
    p.pinned_at = utcnow() if pinned else None
    audit.record(db, user, "post.pin" if pinned else "post.unpin", "post", p.id, f"c/{p.community.slug} · publicación #{p.id}", plain_title(p.title)[:100])
    db.commit()
    return p


def set_spoiler(db: Session, user: User, post_id: int, spoiler: bool) -> Post:
    """Poner o quitar la etiqueta: el autor o quien modera la comunidad. No cuenta como edición."""
    p = get_post(db, post_id)
    moderates = can_moderate(db, user, p.community_id)
    if p.author_id != user.id and not moderates:
        raise Forbidden("Solo el autor o un moderador puede marcar el spoiler")
    if not moderates:
        site_settings.ensure_can_write(db, user)
    if p.deleted:
        raise BadRequest("La publicación fue eliminada")
    if p.is_spoiler == spoiler:
        return p
    p.is_spoiler = spoiler
    if p.author_id != user.id:
        audit.record(db, user, "post.spoiler" if spoiler else "post.unspoiler", "post", p.id, f"c/{p.community.slug} · publicación #{p.id}", plain_title(p.title)[:100])
    db.commit()
    return p


def delete_post(db: Session, user: User, post_id: int) -> None:
    p = get_post(db, post_id)
    if p.author_id != user.id and not can_moderate(db, user, p.community_id):
        raise Forbidden("No puedes eliminar esta publicación")
    if p.deleted:
        return  # ya estaba borrado: no registrar de nuevo ni volverlo restaurable
    p.deleted = True
    translations.forget(db, "post", p.id)
    if p.author_id != user.id:
        audit.record(db, user, "content.remove", "post", p.id, f"Publicación #{p.id}", plain_title(p.title)[:100])
        close_open_reports(db, "post", p.id, "removed")
    # Lo que quita un moderador se puede restaurar; lo que borra su autor, no.
    image = p.image_url if p.author_id == user.id else None
    release = image_cleanup.releasable(db, p.id, image)
    if image and not image_cleanup.reported(db, p.id):
        p.image_url = None  # una publicación borrada por su autor deja de retener la imagen
    db.commit()
    if release:
        uploads.delete_image(image)


def vote_post(db: Session, user: User, post_id: int, value: int) -> tuple[int, int]:
    return apply_vote(db, user, "post", get_post(db, post_id), value)
