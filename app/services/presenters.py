"""Serialización: convierte modelos de dominio en esquemas de salida.

Aquí se aplica la regla del anonimato: si el contenido es anónimo, el autor solo se expone
con su seudónimo.
"""
from sqlalchemy.orm import Session

from app import schemas as s
from app.core.security import pseudonym
from app.core.text import plain_title
from app.models import Comment, Community, Post, User
from app.services import communities as community_service
from app.services.reputation import user_stats
from app.services.saved import is_saved
from app.services.votes import my_vote


def author_out(user: User, is_anonymous: bool, post_id: int) -> s.AuthorOut:
    if is_anonymous:
        return s.AuthorOut(username=pseudonym(user.id, post_id), anonymous=True)
    return s.AuthorOut(
        username=user.username, display_name=user.display_name, avatar_url=user.avatar_url
    )


def post_out(db: Session, post: Post, viewer: User | None) -> s.PostOut:
    return s.PostOut(
        id=post.id,
        community=post.community.slug,
        title="[eliminado]" if post.deleted else plain_title(post.title),
        body="" if post.deleted else post.body,
        kind=post.kind,
        url=None if post.deleted else post.url,
        image_url=None if post.deleted else post.image_url,
        author=author_out(post.author, post.is_anonymous, post.id),
        score=post.score,
        comment_count=post.comment_count,
        my_vote=my_vote(db, viewer, "post", post.id),
        saved=is_saved(db, viewer, post.id),
        tags=[t.name for t in post.tags],
        created_at=post.created_at,
        edited=post.edited_at is not None,
    )


def posts_out(db: Session, posts: list[Post], viewer: User | None) -> list[s.PostOut]:
    return [post_out(db, p, viewer) for p in posts]


def comment_out(db: Session, c: Comment, viewer: User | None) -> s.CommentOut:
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


def community_out(db: Session, c: Community, viewer: User | None) -> s.CommunityOut:
    is_member = bool(viewer and community_service.get_membership(db, viewer, c.id))
    return s.CommunityOut(
        id=c.id,
        slug=c.slug,
        name=c.name,
        description=c.description,
        kind=c.kind,
        allow_anonymous=c.allow_anonymous,
        member_count=community_service.member_count(db, c),
        is_member=is_member,
        archived=c.archived_at is not None,
        rules=community_service.rules_list(c),
        can_moderate=bool(viewer and community_service.can_moderate(db, viewer, c.id)),
        can_manage=bool(viewer and community_service.can_manage(db, viewer, c.id)),
    )


def user_profile(db: Session, user: User) -> s.UserProfile:
    return s.UserProfile(**s.UserOut.model_validate(user).model_dump(), **user_stats(db, user))


def user_me(db: Session, user: User) -> s.UserMe:
    return s.UserMe(
        **s.UserOut.model_validate(user).model_dump(),
        email=user.email,
        is_admin=user.is_admin,
        **user_stats(db, user),
    )
