"""Serialización: convierte modelos de dominio en esquemas de salida.

Aquí se aplica la regla del anonimato: si el contenido es anónimo, el autor solo se expone
con su seudónimo.
"""
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app import schemas as s
from app.core.security import NO_PASSWORD, pseudonym
from app.models import Comment, Community, Membership, Post, SavedPost, User, Vote
from app.services import communities as community_service
from app.services.reputation import user_stats


class _Page:
    """Lo que hace falta para mostrar una página entera, pedido por lotes y no fila a fila."""

    def __init__(self, db: Session, viewer: User | None, author_ids: set[int], community_ids: set[int]):
        self.viewer = viewer
        people = author_ids | ({viewer.id} if viewer else set())
        self.roles: dict[tuple[int, int], str] = {}
        if people and community_ids:
            rows = db.execute(select(Membership.user_id, Membership.community_id, Membership.role).where(
                Membership.user_id.in_(people), Membership.community_id.in_(community_ids)))
            self.roles = {(user_id, community_id): role for user_id, community_id, role in rows}

    def role(self, user: User, community_id: int) -> str | None:
        if user.is_admin:
            return "admin"
        return "mod" if self.roles.get((user.id, community_id)) in ("moderator", "admin") else None

    def moderates(self, community_id: int) -> bool:
        return bool(self.viewer and self.role(self.viewer, community_id))

    def permissions(self, author_id: int, community_id: int, deleted: bool) -> dict:
        mine = bool(self.viewer and self.viewer.id == author_id) and not deleted
        return {"deleted": deleted, "is_mine": mine, "can_delete": mine or (not deleted and self.moderates(community_id))}

    def author(self, user: User, is_anonymous: bool, post_id: int, community_id: int) -> s.AuthorOut:
        if is_anonymous:
            return s.AuthorOut(username=pseudonym(user.id, post_id), anonymous=True)
        if user.deleted_at is not None:
            return s.AuthorOut(username=user.username, anonymous=True, removed=True)
        return s.AuthorOut(
            username=user.username,
            display_name=user.display_name,
            avatar_url=user.avatar_url,
            is_verified=user.is_verified,
            role=self.role(user, community_id),
        )


def _my_votes(db: Session, viewer: User | None, target_type: str, ids: list[int]) -> dict[int, int]:
    if not viewer or not ids:
        return {}
    rows = db.execute(select(Vote.target_id, Vote.value).where(
        Vote.user_id == viewer.id, Vote.target_type == target_type, Vote.target_id.in_(ids)))
    return {target_id: value for target_id, value in rows}


def post_out(db: Session, post: Post, viewer: User | None) -> s.PostOut:
    return posts_out(db, [post], viewer)[0]


def posts_out(db: Session, posts: list[Post], viewer: User | None) -> list[s.PostOut]:
    if not posts:
        return []
    ids = [p.id for p in posts]
    # Rellena autor, comunidad y etiquetas de todas a la vez.
    db.scalars(select(Post).where(Post.id.in_(ids)).options(
        selectinload(Post.author), selectinload(Post.community), selectinload(Post.tags))).all()
    page = _Page(db, viewer, {p.author_id for p in posts}, {p.community_id for p in posts})
    votes = _my_votes(db, viewer, "post", ids)
    saved = set(db.scalars(select(SavedPost.post_id).where(
        SavedPost.user_id == viewer.id, SavedPost.post_id.in_(ids)))) if viewer else set()
    return [s.PostOut(
        **page.permissions(post.author_id, post.community_id, post.deleted),
        id=post.id,
        community=post.community.slug,
        title="[eliminado]" if post.deleted else post.title,
        body="" if post.deleted else post.body,
        kind=post.kind,
        url=None if post.deleted else post.url,
        image_url=None if post.deleted else post.image_url,
        author=page.author(post.author, post.is_anonymous, post.id, post.community_id),
        score=post.score,
        comment_count=post.comment_count,
        my_vote=votes.get(post.id, 0),
        saved=post.id in saved,
        tags=[t.name for t in post.tags],
        created_at=post.created_at,
        edited=post.edited_at is not None,
        is_spoiler=post.is_spoiler and not post.deleted,
        pinned=post.pinned_at is not None and not post.deleted,
        can_pin=not post.deleted and page.moderates(post.community_id),
    ) for post in posts]


def comment_out(db: Session, c: Comment, viewer: User | None) -> s.CommentOut:
    return comments_out(db, [c], viewer)[0]


def comments_out(db: Session, comments: list[Comment], viewer: User | None) -> list[s.CommentOut]:
    """Comentarios de una misma publicación."""
    if not comments:
        return []
    ids = [c.id for c in comments]
    db.scalars(select(Comment).where(Comment.id.in_(ids)).options(selectinload(Comment.author))).all()
    community_id = db.get(Post, comments[0].post_id).community_id
    page = _Page(db, viewer, {c.author_id for c in comments}, {community_id})
    votes = _my_votes(db, viewer, "comment", ids)
    return [s.CommentOut(
        **page.permissions(c.author_id, community_id, c.deleted),
        id=c.id,
        post_id=c.post_id,
        parent_id=c.parent_id,
        body="[eliminado]" if c.deleted else c.body,
        image_url=None if c.deleted else c.image_url,
        image_spoiler=c.image_spoiler and not c.deleted,
        author=s.AuthorOut(username="[eliminado]", anonymous=True) if c.deleted else page.author(c.author, c.is_anonymous, c.post_id, community_id),
        score=c.score,
        my_vote=votes.get(c.id, 0),
        created_at=c.created_at,
        edited=c.edited_at is not None,
    ) for c in comments]


def community_out(db: Session, c: Community, viewer: User | None) -> s.CommunityOut:
    return communities_out(db, [c], viewer)[0]


def communities_out(db: Session, communities: list[Community], viewer: User | None) -> list[s.CommunityOut]:
    ids = [c.id for c in communities]
    if not ids:
        return []
    members = dict(db.execute(select(Membership.community_id, func.count(Membership.id))
                              .where(Membership.community_id.in_(ids)).group_by(Membership.community_id)).all())
    mine = dict(db.execute(select(Membership.community_id, Membership.role).where(
        Membership.user_id == viewer.id, Membership.community_id.in_(ids))).all()) if viewer else {}
    admin = bool(viewer and viewer.is_admin)
    return [s.CommunityOut(
        id=c.id,
        slug=c.slug,
        name=c.name,
        description=c.description,
        kind=c.kind,
        allow_anonymous=c.allow_anonymous,
        member_count=members.get(c.id, 0),
        is_member=c.id in mine,
        archived=c.archived_at is not None,
        rules=community_service.rules_list(c),
        can_moderate=admin or mine.get(c.id) in ("moderator", "admin"),
        can_manage=admin or mine.get(c.id) == "admin",
    ) for c in communities]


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
