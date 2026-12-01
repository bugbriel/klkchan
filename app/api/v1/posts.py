from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_current_user, get_current_user_optional, get_db
from app.models import User
from app.services import posts, presenters

router = APIRouter(prefix="/posts", tags=["publicaciones"])


@router.get("/{post_id}", response_model=s.PostOut)
def get_post(
    post_id: int,
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_current_user_optional),
):
    return presenters.post_out(db, posts.get_post(db, post_id), viewer)


@router.patch("/{post_id}", response_model=s.PostOut)
def edit_post(
    post_id: int,
    data: s.PostUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return presenters.post_out(db, posts.edit_post(db, user, post_id, data), user)


@router.delete("/{post_id}", status_code=204)
def delete_post(
    post_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    posts.delete_post(db, user, post_id)


@router.put("/{post_id}/vote", response_model=s.VoteOut)
def vote_post(
    post_id: int,
    data: s.VoteIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    score, mine = posts.vote_post(db, user, post_id, data.value)
    return s.VoteOut(score=score, my_vote=mine)
