from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import get_current_user, get_current_user_optional
from ..ratelimit import by_ip
from ..security import create_access_token, hash_password, verify_password
from ..services import post_out, reputation

router = APIRouter(tags=["usuarios"])


def _stats(db: Session, user: m.User) -> dict:
    post_score, post_count = db.execute(
        select(func.coalesce(func.sum(m.Post.score), 0), func.count(m.Post.id)).where(
            m.Post.author_id == user.id, m.Post.deleted.is_(False), m.Post.is_anonymous.is_(False)
        )
    ).one()
    comment_score, comment_count = db.execute(
        select(func.coalesce(func.sum(m.Comment.score), 0), func.count(m.Comment.id)).where(
            m.Comment.author_id == user.id,
            m.Comment.deleted.is_(False),
            m.Comment.is_anonymous.is_(False),
        )
    ).one()
    karma = int(post_score) + int(comment_score)
    founded = db.scalar(
        select(func.count(m.Community.id)).where(m.Community.created_by == user.id)
    )
    level, badges = reputation(karma, post_count, comment_count, bool(founded))
    return {
        "karma": karma,
        "post_count": post_count,
        "comment_count": comment_count,
        "level": level,
        "badges": badges,
    }


@router.post(
    "/auth/register",
    response_model=s.UserMe,
    status_code=201,
    dependencies=[Depends(by_ip("register", 5, 3600))],
)
def register(data: s.UserCreate, db: Session = Depends(get_db)):
    exists = db.scalar(
        select(m.User).where(
            or_(
                func.lower(m.User.username) == data.username.lower(),
                func.lower(m.User.email) == data.email.lower(),
            )
        )
    )
    if exists:
        raise HTTPException(status.HTTP_409_CONFLICT, "Usuario o correo ya registrado")
    user = m.User(
        username=data.username,
        email=data.email.lower(),
        password_hash=hash_password(data.password),
    )
    db.add(user)
    db.commit()
    return s.UserMe(
        **s.UserOut.model_validate(user).model_dump(),
        email=user.email,
        is_admin=user.is_admin,
        **_stats(db, user),
    )


@router.post(
    "/auth/token", response_model=s.Token, dependencies=[Depends(by_ip("login", 10, 60))]
)
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    ident = form.username.lower()
    user = db.scalar(
        select(m.User).where(
            or_(func.lower(m.User.username) == ident, func.lower(m.User.email) == ident)
        )
    )
    if not user or not verify_password(form.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Credenciales incorrectas")
    return s.Token(access_token=create_access_token(user.id))


@router.get("/users/me", response_model=s.UserMe)
def me(user: m.User = Depends(get_current_user), db: Session = Depends(get_db)):
    return s.UserMe(
        **s.UserOut.model_validate(user).model_dump(),
        email=user.email,
        is_admin=user.is_admin,
        **_stats(db, user),
    )


@router.patch("/users/me", response_model=s.UserOut)
def update_me(
    data: s.UserUpdate, user: m.User = Depends(get_current_user), db: Session = Depends(get_db)
):
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(user, field, value)
    db.commit()
    return user


@router.get("/users/{username}", response_model=s.UserProfile)
def profile(username: str, db: Session = Depends(get_db)):
    user = db.scalar(select(m.User).where(func.lower(m.User.username) == username.lower()))
    if not user:
        raise HTTPException(404, "Usuario no encontrado")
    return s.UserProfile(**s.UserOut.model_validate(user).model_dump(), **_stats(db, user))


@router.get("/users/{username}/posts", response_model=list[s.PostOut])
def user_posts(
    username: str,
    limit: int = 20,
    offset: int = 0,
    db: Session = Depends(get_db),
    viewer: m.User | None = Depends(get_current_user_optional),
):
    """Solo publicaciones NO anónimas: el anonimato nunca debe filtrarse por el perfil."""
    user = db.scalar(select(m.User).where(func.lower(m.User.username) == username.lower()))
    if not user:
        raise HTTPException(404, "Usuario no encontrado")
    posts = db.scalars(
        select(m.Post)
        .where(
            m.Post.author_id == user.id,
            m.Post.is_anonymous.is_(False),
            m.Post.deleted.is_(False),
        )
        .order_by(m.Post.id.desc())
        .limit(min(limit, 50))
        .offset(offset)
    ).all()
    return [post_out(db, p, viewer) for p in posts]
