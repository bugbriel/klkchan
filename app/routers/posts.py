from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import get_current_user, get_current_user_optional
from ..models import utcnow
from ..ratelimit import by_user
from ..services import apply_vote, can_moderate, comment_out, notify, post_out, sync_tags

router = APIRouter(tags=["publicaciones"])


def _post(db: Session, post_id: int) -> m.Post:
    p = db.get(m.Post, post_id)
    if not p:
        raise HTTPException(404, "Publicación no encontrada")
    return p


def _comment(db: Session, comment_id: int) -> m.Comment:
    c = db.get(m.Comment, comment_id)
    if not c:
        raise HTTPException(404, "Comentario no encontrado")
    return c


@router.get("/posts/{post_id}", response_model=s.PostOut)
def get_post(
    post_id: int,
    db: Session = Depends(get_db),
    viewer: m.User | None = Depends(get_current_user_optional),
):
    return post_out(db, _post(db, post_id), viewer)


@router.patch("/posts/{post_id}", response_model=s.PostOut)
def edit_post(
    post_id: int,
    data: s.PostUpdate,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Solo el autor puede editar (ni siquiera un moderador: puede eliminar, no reescribir)."""
    p = _post(db, post_id)
    if p.deleted:
        raise HTTPException(400, "La publicación fue eliminada")
    if p.author_id != user.id:
        raise HTTPException(403, "Solo el autor puede editar")
    changes = data.model_dump(exclude_unset=True, exclude_none=True)
    if not changes:
        raise HTTPException(400, "Nada que cambiar")
    for field, value in changes.items():
        setattr(p, field, value)
    p.edited_at = utcnow()
    sync_tags(db, p)
    db.commit()
    return post_out(db, p, user)


@router.delete("/posts/{post_id}", status_code=204)
def delete_post(
    post_id: int, user: m.User = Depends(get_current_user), db: Session = Depends(get_db)
):
    p = _post(db, post_id)
    if p.author_id != user.id and not can_moderate(db, user, p.community_id):
        raise HTTPException(403, "No puedes eliminar esta publicación")
    p.deleted = True
    db.commit()


@router.put("/posts/{post_id}/vote", response_model=s.VoteOut)
def vote_post(
    post_id: int,
    data: s.VoteIn,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    score, mine = apply_vote(db, user, "post", _post(db, post_id), data.value)
    return s.VoteOut(score=score, my_vote=mine)


@router.get("/posts/{post_id}/comments", response_model=list[s.CommentOut])
def list_comments(
    post_id: int,
    db: Session = Depends(get_db),
    viewer: m.User | None = Depends(get_current_user_optional),
):
    """Árbol de comentarios anidados (respuestas dentro de `replies`)."""
    _post(db, post_id)
    rows = db.scalars(
        select(m.Comment).where(m.Comment.post_id == post_id).order_by(m.Comment.id)
    ).all()
    nodes = {c.id: comment_out(db, c, viewer) for c in rows}
    roots: list[s.CommentOut] = []
    for c in rows:
        node = nodes[c.id]
        if c.parent_id and c.parent_id in nodes:
            nodes[c.parent_id].replies.append(node)
        else:
            roots.append(node)
    roots.sort(key=lambda n: (-n.score, n.id))
    return roots


@router.post(
    "/posts/{post_id}/comments",
    response_model=s.CommentOut,
    status_code=201,
    dependencies=[Depends(by_user("comment", 30, 60))],
)
def create_comment(
    post_id: int,
    data: s.CommentCreate,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = _post(db, post_id)
    if post.deleted:
        raise HTTPException(400, "La publicación fue eliminada")
    if data.parent_id:
        parent = _comment(db, data.parent_id)
        if parent.post_id != post_id:
            raise HTTPException(400, "El comentario padre no pertenece a esta publicación")
    if data.is_anonymous and not post.community.allow_anonymous:
        raise HTTPException(400, "Esta comunidad no permite comentarios anónimos")
    c = m.Comment(
        post_id=post_id,
        author_id=user.id,
        parent_id=data.parent_id,
        body=data.body,
        is_anonymous=data.is_anonymous,
    )
    db.add(c)
    db.flush()
    post.comment_count += 1
    if data.parent_id:
        notify(db, parent.author_id, user.id, "reply", post_id, c.id)
    else:
        notify(db, post.author_id, user.id, "comment", post_id, c.id)
    db.commit()
    return comment_out(db, c, user)


@router.patch("/comments/{comment_id}", response_model=s.CommentOut)
def edit_comment(
    comment_id: int,
    data: s.CommentUpdate,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = _comment(db, comment_id)
    if c.deleted:
        raise HTTPException(400, "El comentario fue eliminado")
    if c.author_id != user.id:
        raise HTTPException(403, "Solo el autor puede editar")
    c.body = data.body
    c.edited_at = utcnow()
    db.commit()
    return comment_out(db, c, user)


@router.delete("/comments/{comment_id}", status_code=204)
def delete_comment(
    comment_id: int, user: m.User = Depends(get_current_user), db: Session = Depends(get_db)
):
    c = _comment(db, comment_id)
    post = _post(db, c.post_id)
    if c.author_id != user.id and not can_moderate(db, user, post.community_id):
        raise HTTPException(403, "No puedes eliminar este comentario")
    c.deleted = True
    db.commit()


@router.put("/comments/{comment_id}/vote", response_model=s.VoteOut)
def vote_comment(
    comment_id: int,
    data: s.VoteIn,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    score, mine = apply_vote(db, user, "comment", _comment(db, comment_id), data.value)
    return s.VoteOut(score=score, my_vote=mine)
