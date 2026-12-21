from sqlalchemy.orm import Session

from app.core.clock import utcnow
from app.core.errors import BadRequest, Forbidden, NotFound
from app.models import Community, Post, User
from app.schemas.post import PostCreate, PostUpdate
from app.services import audit, site_settings
from app.services.report_state import close_open_reports
from app.services.communities import can_moderate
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
    )
    db.add(post)
    db.flush()
    sync_tags(db, post)
    db.commit()
    return post


def edit_post(db: Session, user: User, post_id: int, data: PostUpdate) -> Post:
    """Solo el autor puede editar (ni siquiera un moderador: puede eliminar, no reescribir)."""
    p = get_post(db, post_id)
    if p.deleted:
        raise BadRequest("La publicación fue eliminada")
    if p.author_id != user.id:
        raise Forbidden("Solo el autor puede editar")
    changes = data.model_dump(exclude_unset=True, exclude_none=True)
    if not changes:
        raise BadRequest("Nada que cambiar")
    for field, value in changes.items():
        setattr(p, field, value)
    p.edited_at = utcnow()
    sync_tags(db, p)
    db.commit()
    return p


def delete_post(db: Session, user: User, post_id: int) -> None:
    p = get_post(db, post_id)
    if p.author_id != user.id and not can_moderate(db, user, p.community_id):
        raise Forbidden("No puedes eliminar esta publicación")
    if p.deleted:
        return  # ya estaba borrado: no registrar de nuevo ni volverlo restaurable
    p.deleted = True
    if p.author_id != user.id:
        audit.record(db, user, "content.remove", "post", p.id, f"Publicación #{p.id}", p.title[:100])
        close_open_reports(db, "post", p.id, "removed")
    db.commit()


def vote_post(db: Session, user: User, post_id: int, value: int) -> tuple[int, int]:
    return apply_vote(db, user, "post", get_post(db, post_id), value)
