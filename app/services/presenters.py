"""Serialización: convierte modelos de dominio en esquemas de salida.

Aquí se aplica la regla del anonimato: si el contenido es anónimo, el autor solo se expone
con su seudónimo.
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import schemas as s
from app.core.security import NO_PASSWORD, pseudonym
from app.models import Comment, Community, Membership, Post, User
from app.services import communities as community_service
from app.services.reputation import user_stats
from app.services.saved import is_saved
from app.services.votes import my_vote


def _role(db: Session, user: User, community_id: int) -> str | None:
    if user.is_admin:
        return "admin"
    mem = community_service.get_membership(db, user, community_id)
    return "mod" if mem and mem.role in ("moderator", "admin") else None


def author_out(db: Session, user: User, is_anonymous: bool, post_id: int, community_id: int) -> s.AuthorOut:
    if is_anonymous:
        return s.AuthorOut(username=pseudonym(user.id, post_id), anonymous=True)
    return s.AuthorOut(
        username=user.username,
        display_name=user.display_name,
        avatar_url=user.avatar_url,
        is_verified=user.is_verified,
        role=_role(db, user, community_id),
    )


def _permissions(db: Session, viewer: User | None, author_id: int, community_id: int, deleted: bool) -> dict:
    mine = bool(viewer and viewer.id == author_id) and not deleted
    moderates = bool(viewer and not deleted and community_service.can_moderate(db, viewer, community_id))
    return {"deleted": deleted, "is_mine": mine, "can_delete": mine or moderates}


def post_out(db: Session, post: Post, viewer: User | None) -> s.PostOut:
    return s.PostOut(
        **_permissions(db, viewer, post.author_id, post.community_id, post.deleted),
        id=post.id,
        community=post.community.slug,
        title="[eliminado]" if post.deleted else post.title,
        body="" if post.deleted else post.body,
        kind=post.kind,
        url=None if post.deleted else post.url,
        image_url=None if post.deleted else post.image_url,
        author=author_out(db, post.author, post.is_anonymous, post.id, post.community_id),
        score=post.score,
        comment_count=post.comment_count,
        my_vote=my_vote(db, viewer, "post", post.id),
        saved=is_saved(db, viewer, post.id),
        tags=[t.name for t in post.tags],
        created_at=post.created_at,
        edited=post.edited_at is not None,
        is_spoiler=post.is_spoiler and not post.deleted,
        pinned=post.pinned_at is not None and not post.deleted,
        can_pin=bool(viewer and not post.deleted and community_service.can_moderate(db, viewer, post.community_id)),
    )


def posts_out(db: Session, posts: list[Post], viewer: User | None) -> list[s.PostOut]:
    return [post_out(db, p, viewer) for p in posts]


def comment_out(db: Session, c: Comment, viewer: User | None) -> s.CommentOut:
    community_id = db.get(Post, c.post_id).community_id
    return s.CommentOut(
        **_permissions(db, viewer, c.author_id, community_id, c.deleted),
        id=c.id,
        post_id=c.post_id,
        parent_id=c.parent_id,
        body="[eliminado]" if c.deleted else c.body,
        image_url=None if c.deleted else c.image_url,
        image_spoiler=c.image_spoiler and not c.deleted,
        author=s.AuthorOut(username="[eliminado]", anonymous=True) if c.deleted else author_out(db, c.author, c.is_anonymous, c.post_id, community_id),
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
    moderates = db.scalar(select(Membership.id).where(
        Membership.user_id == user.id, Membership.role.in_(("moderator", "admin"))
    ).limit(1))
    return s.UserProfile(**s.UserOut.model_validate(user).model_dump(), **user_stats(db, user), is_moderator=moderates is not None)


def user_me(db: Session, user: User) -> s.UserMe:
    return s.UserMe(
        **s.UserOut.model_validate(user).model_dump(),
        email=user.email,
        has_password=user.password_hash != NO_PASSWORD,
        **user_stats(db, user),
    )
