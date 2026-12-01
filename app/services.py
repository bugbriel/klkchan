"""Lógica compartida: serialización, votos, etiquetas y ranking."""
import re
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import models as m
from . import schemas as s
from .security import pseudonym

HASHTAG_RE = re.compile(r"(?<!\w)#([\wáéíóúñÁÉÍÓÚÑ]{2,50})")


def extract_tags(text: str) -> set[str]:
    return {t.lower() for t in HASHTAG_RE.findall(text)}


def sync_tags(db: Session, post: m.Post) -> None:
    names = extract_tags(f"{post.title} {post.body}")
    post.tags = []
    for name in names:
        tag = db.scalar(select(m.Tag).where(m.Tag.name == name))
        if tag is None:
            tag = m.Tag(name=name)
            db.add(tag)
        post.tags.append(tag)


def author_out(user: m.User, is_anonymous: bool, post_id: int) -> s.AuthorOut:
    if is_anonymous:
        return s.AuthorOut(username=pseudonym(user.id, post_id), anonymous=True)
    return s.AuthorOut(
        username=user.username, display_name=user.display_name, avatar_url=user.avatar_url
    )


def my_vote(db: Session, viewer: m.User | None, target_type: str, target_id: int) -> int:
    if viewer is None:
        return 0
    v = db.scalar(
        select(m.Vote.value).where(
            m.Vote.user_id == viewer.id,
            m.Vote.target_type == target_type,
            m.Vote.target_id == target_id,
        )
    )
    return v or 0


def post_out(db: Session, post: m.Post, viewer: m.User | None) -> s.PostOut:
    return s.PostOut(
        id=post.id,
        community=post.community.slug,
        title="[eliminado]" if post.deleted else post.title,
        body="" if post.deleted else post.body,
        kind=post.kind,
        url=None if post.deleted else post.url,
        image_url=None if post.deleted else post.image_url,
        author=author_out(post.author, post.is_anonymous, post.id),
        score=post.score,
        comment_count=post.comment_count,
        my_vote=my_vote(db, viewer, "post", post.id),
        tags=[t.name for t in post.tags],
        created_at=post.created_at,
        edited=post.edited_at is not None,
    )


def comment_out(db: Session, c: m.Comment, viewer: m.User | None) -> s.CommentOut:
    return s.CommentOut(
        id=c.id,
        post_id=c.post_id,
        parent_id=c.parent_id,
        body="[eliminado]" if c.deleted else c.body,
        author=author_out(c.author, c.is_anonymous, c.post_id),
        score=c.score,
        my_vote=my_vote(db, viewer, "comment", c.id),
        created_at=c.created_at,
        edited=c.edited_at is not None,
    )


def apply_vote(
    db: Session, user: m.User, target_type: str, target: m.Post | m.Comment, value: int
) -> tuple[int, int]:
    """Aplica/cambia/quita el voto de `user` y recalcula la puntuación. Devuelve (score, my_vote)."""
    vote = db.scalar(
        select(m.Vote).where(
            m.Vote.user_id == user.id,
            m.Vote.target_type == target_type,
            m.Vote.target_id == target.id,
        )
    )
    if value == 0:
        if vote:
            db.delete(vote)
    elif vote:
        vote.value = value
    else:
        db.add(
            m.Vote(user_id=user.id, target_type=target_type, target_id=target.id, value=value)
        )
    db.flush()
    target.score = (
        db.scalar(
            select(func.coalesce(func.sum(m.Vote.value), 0)).where(
                m.Vote.target_type == target_type, m.Vote.target_id == target.id
            )
        )
        or 0
    )
    db.commit()
    return target.score, value


def hot_rank(score: int, created_at: datetime) -> float:
    """Ranking tipo Reddit/Hacker News: puntos con decaimiento por antigüedad."""
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=timezone.utc)
    age_h = (datetime.now(timezone.utc) - created_at).total_seconds() / 3600
    return (max(score, 0) + 1) / (age_h + 2) ** 1.5


def query_posts(
    db: Session,
    where: list,
    sort: str,
    limit: int,
    offset: int,
    max_id: int | None,
) -> list[m.Post]:
    """Lista publicaciones. `new` admite `max_id` (paginación estilo Mastodon);
    `top` y `hot` usan `offset`."""
    limit = max(1, min(limit, 50))
    stmt = select(m.Post).where(m.Post.deleted.is_(False), *where)
    if sort == "new":
        if max_id:
            stmt = stmt.where(m.Post.id < max_id)
        return list(db.scalars(stmt.order_by(m.Post.id.desc()).limit(limit).offset(offset)))
    if sort == "top":
        stmt = stmt.order_by(m.Post.score.desc(), m.Post.id.desc())
        return list(db.scalars(stmt.limit(limit).offset(offset)))
    # hot: candidatas recientes ordenadas por ranking con decaimiento
    candidates = list(db.scalars(stmt.order_by(m.Post.id.desc()).limit(500)))
    candidates.sort(key=lambda p: hot_rank(p.score, p.created_at), reverse=True)
    return candidates[offset : offset + limit]


LEVELS = [(1000, "Leyenda"), (200, "Cacique"), (50, "Compay"), (10, "Vecino"), (0, "Novato")]


def reputation(karma: int, posts: int, comments: int, founder: bool) -> tuple[str, list[str]]:
    """Nivel por karma e insignias derivadas (solo actividad pública, no anónima)."""
    level = next(name for threshold, name in LEVELS if karma >= threshold)
    badges = []
    if founder:
        badges.append("Fundador")
    if posts >= 10:
        badges.append("Publicador")
    if comments >= 50:
        badges.append("Conversador")
    if karma >= 100:
        badges.append("Querido")
    return level, badges


def notify(
    db: Session, recipient_id: int, actor_id: int, kind: str, post_id: int, comment_id: int
) -> None:
    if recipient_id != actor_id:
        db.add(
            m.Notification(
                user_id=recipient_id, kind=kind, post_id=post_id, comment_id=comment_id
            )
        )


def get_membership(db: Session, user: m.User, community_id: int) -> m.Membership | None:
    return db.scalar(
        select(m.Membership).where(
            m.Membership.user_id == user.id, m.Membership.community_id == community_id
        )
    )


def can_moderate(db: Session, user: m.User, community_id: int) -> bool:
    if user.is_admin:
        return True
    mem = get_membership(db, user, community_id)
    return bool(mem and mem.role in ("moderator", "admin"))
