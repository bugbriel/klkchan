from sqlalchemy import select
from sqlalchemy.orm import Session

from app import schemas as s
from app.core.clock import utcnow
from app.core.errors import BadRequest, Forbidden, NotFound
from app.models import Comment, User, Post
from app.schemas.comment import CommentCreate, CommentUpdate
from app.services import audit, image_cleanup, site_settings, translations, uploads
from app.services.comment_state import set_comment_deleted
from app.services.report_state import close_open_reports
from app.services.communities import can_moderate
from app.services.mentions import notify_mentions
from app.services.notifications import notify
from app.services.posts import get_post
from app.services.presenters import comments_out
from app.services.votes import apply_vote


def get_comment(db: Session, comment_id: int) -> Comment:
    c = db.get(Comment, comment_id)
    if not c:
        raise NotFound("Comentario no encontrado")
    return c


# Respuestas que viajan con cada hilo; el resto se pide con «Ver más respuestas».
REPLIES = 30


def comment_tree(
    db: Session, post_id: int, viewer: User | None, sort: str = "best",
    limit: int = 50, offset: int = 0, focus: list[int] | None = None,
    full: list[int] | None = None,
) -> list[s.CommentOut]:
    """Árbol de comentarios anidados. Se pagina por hilos: cada página son `limit` comentarios
    de primer nivel con sus primeras `REPLIES` respuestas; los hilos de `full` van enteros.
    Los hilos y comentarios de `focus` se incluyen siempre."""
    get_post(db, post_id)
    rows = db.execute(select(Comment.id, Comment.parent_id, Comment.score, Comment.deleted)
                      .where(Comment.post_id == post_id).order_by(Comment.id)).all()
    parent = {r.id: r.parent_id for r in rows}
    # Un eliminado desaparece; solo queda si tiene respuestas, para no dejarlas colgando.
    visible: set[int] = set()
    for r in reversed(rows):  # cada respuesta tiene un id mayor que su padre
        if not r.deleted or r.id in visible:
            visible.add(r.id)
            if r.parent_id in parent:
                visible.add(r.parent_id)
    root_of: dict[int, int] = {}
    for r in rows:
        root_of[r.id] = root_of.get(r.parent_id, r.id)
    roots = [r for r in rows if r.parent_id not in parent and r.id in visible]
    if sort == "best":
        roots.sort(key=lambda r: (-r.score, r.id))
    elif sort == "new":
        roots.reverse()
    page = [r.id for r in roots[offset : offset + limit]]
    shown = {r.id for r in roots}
    for wanted in focus or []:
        root = root_of.get(wanted)
        if root in shown and root not in page:
            page.append(root)

    chosen = set(page)
    whole = set(full or [])
    ids, sent, hidden = [], {}, {}
    wanted_ids: set[int] = set()
    for wanted in focus or []:
        while wanted in parent and wanted not in wanted_ids:  # el enlazado y sus padres
            wanted_ids.add(wanted)
            wanted = parent[wanted]
    for r in rows:  # en orden de id: un padre siempre entra antes que sus respuestas
        root = root_of[r.id]
        if r.id not in visible or root not in chosen:
            continue
        if r.id != root:
            if sent.get(root, 0) < REPLIES or root in whole or r.id in wanted_ids:
                sent[root] = sent.get(root, 0) + 1
            else:
                hidden[root] = hidden.get(root, 0) + (0 if r.deleted else 1)
                continue
        ids.append(r.id)
    if not ids:
        return []
    comments = list(db.scalars(select(Comment).where(Comment.id.in_(ids)).order_by(Comment.id)))
    nodes = {node.id: node for node in comments_out(db, comments, viewer)}
    for c in comments:
        if c.parent_id in nodes:
            nodes[c.parent_id].replies.append(nodes[c.id])
    for root, count in hidden.items():
        nodes[root].hidden_replies = count
    return [nodes[i] for i in page]


def create_comment(db: Session, user: User, post_id: int, data: CommentCreate) -> Comment:
    site_settings.ensure_can_write(db, user)
    post = get_post(db, post_id)
    if post.deleted:
        raise BadRequest("La publicación fue eliminada")
    parent = None
    if data.parent_id:
        parent = get_comment(db, data.parent_id)
        if parent.post_id != post_id:
            raise BadRequest("El comentario padre no pertenece a esta publicación")
    if post.community.archived_at is not None:
        raise BadRequest("Esta comunidad está archivada y ya no admite comentarios")
    if data.is_anonymous and not post.community.allow_anonymous:
        raise BadRequest("Esta comunidad no permite comentarios anónimos")
    if data.image_url and not uploads.is_own_upload(data.image_url):
        raise BadRequest("Solo se pueden adjuntar imágenes subidas a KLKChan")
    c = Comment(
        image_url=data.image_url,
        image_spoiler=bool(data.image_url and data.image_spoiler),
        post_id=post_id,
        author_id=user.id,
        parent_id=data.parent_id,
        body=data.body,
        is_anonymous=data.is_anonymous,
    )
    db.add(c)
    db.flush()
    post.comment_count = Post.comment_count + 1  # suma en la base: sin perder comentarios simultáneos
    answered = parent.author_id if parent else post.author_id
    notify(db, answered, user.id, "reply" if parent else "comment", post_id, c.id)
    notify_mentions(db, user, c.body, post_id, c.id, skip=answered)
    db.commit()
    return c


def edit_comment(db: Session, user: User, comment_id: int, data: CommentUpdate) -> Comment:
    c = get_comment(db, comment_id)
    if c.deleted:
        raise BadRequest("El comentario fue eliminado")
    if c.author_id != user.id:
        raise Forbidden("Solo el autor puede editar")
    site_settings.ensure_can_write(db, user)
    if get_post(db, c.post_id).community.archived_at is not None:
        raise BadRequest("Esta comunidad está archivada y ya no admite cambios")
    c.body = data.body
    c.edited_at = utcnow()
    db.commit()
    return c


def delete_comment(db: Session, user: User, comment_id: int) -> None:
    c = get_comment(db, comment_id)
    post = get_post(db, c.post_id)
    if c.author_id != user.id and not can_moderate(db, user, post.community_id):
        raise Forbidden("No puedes eliminar este comentario")
    if c.deleted:
        return  # ya estaba borrado: no registrar de nuevo ni volverlo restaurable
    set_comment_deleted(db, c, True)
    translations.forget(db, "comment", c.id)
    if c.author_id != user.id:
        audit.record(db, user, "content.remove", "comment", c.id, f"Comentario #{c.id}", c.body[:100])
        close_open_reports(db, "comment", c.id, "removed")
    # Lo que borra su autor no conserva la imagen; lo que quita un moderador se puede restaurar.
    image = c.image_url if c.author_id == user.id and not image_cleanup.reported(db, c.id, "comment") else None
    if image:
        c.image_url = None
        db.flush()  # la sesión no vacía sola antes de consultar
    release = bool(image) and image_cleanup.unused(db, image)
    db.commit()
    if release:
        uploads.delete_image(image)


def vote_comment(db: Session, user: User, comment_id: int, value: int) -> tuple[int, int]:
    return apply_vote(db, user, "comment", get_comment(db, comment_id), value)
