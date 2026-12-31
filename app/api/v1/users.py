from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_current_user, get_current_user_optional, get_db
from app.api.rate_limits import by_user
from app.models import User
from app.services import accounts, feed, oauth, presenters, sessions, users

router = APIRouter(prefix="/users", tags=["usuarios"])


@router.get("/me", response_model=s.UserMe)
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return presenters.user_me(db, user)


@router.patch("/me", response_model=s.UserOut)
def update_me(
    data: s.UserUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    return users.update_profile(db, user, data)


@router.post("/me/delete", status_code=204, dependencies=[Depends(by_user("delete-account", 5, 600))])
def delete_me(
    data: s.AccountDelete, response: Response,
    user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    accounts.delete_account(db, user, data.username, data.password)
    sessions.clear_cookie(response)


@router.get("/me/identities", response_model=list[str])
def identities(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return oauth.providers_of(db, user)


@router.delete("/me/identities/{provider}", status_code=204)
def disconnect(provider: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    oauth.unlink(db, user, provider)


@router.get("/{username}", response_model=s.UserProfile)
def profile(username: str, db: Session = Depends(get_db)):
    return presenters.user_profile(db, users.get_by_username(db, username))


@router.get("/{username}/posts", response_model=list[s.PostOut])
def user_posts(
    username: str,
    limit: int = 20,
    offset: int = 0,
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_current_user_optional),
):
    user = users.get_by_username(db, username)
    return presenters.posts_out(db, feed.user_public_posts(db, user, limit, offset), viewer)
