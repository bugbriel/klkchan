from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_current_user, get_current_user_optional, get_db
from app.models import User
from app.services import posts, presenters, saved

router = APIRouter(prefix="/posts", tags=["publicaciones"])


@router.get("/saved/mine", response_model=list[s.PostOut])
def my_saved_posts(
    limit: int = 20,
    offset: int = 0,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return presenters.posts_out(db, saved.list_saved(db, user, limit, offset), user)


@router.put("/{post_id}/save", status_code=204)
def save_post(post_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    saved.set_saved(db, user, posts.get_post(db, post_id), True)


@router.delete("/{post_id}/save", status_code=204)
def unsave_post(post_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    saved.set_saved(db, user, posts.get_post(db, post_id), False)


@router.get("/{post_id}", response_model=s.PostOut)
def get_post(
    post_id: int,
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_current_user_optional),
):
    return presenters.post_out(db, posts.get_post(db, post_id), viewer)


@router.put("/{post_id}/spoiler", response_model=s.PostOut)
def mark_spoiler(post_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return presenters.post_out(db, posts.set_spoiler(db, user, post_id, True), user)


@router.delete("/{post_id}/spoiler", response_model=s.PostOut)
def unmark_spoiler(post_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return presenters.post_out(db, posts.set_spoiler(db, user, post_id, False), user)


@router.put("/{post_id}/pin", response_model=s.PostOut)
def pin_post(post_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return presenters.post_out(db, posts.set_pinned(db, user, post_id, True), user)


@router.delete("/{post_id}/pin", response_model=s.PostOut)
def unpin_post(post_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return presenters.post_out(db, posts.set_pinned(db, user, post_id, False), user)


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
