from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_current_user, get_current_user_optional, get_db
from app.api.rate_limits import by_user
from app.models import User
from app.services import comments, presenters

router = APIRouter(tags=["comentarios"])


@router.get("/posts/{post_id}/comments", response_model=list[s.CommentOut])
def list_comments(
    post_id: int,
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_current_user_optional),
    sort: Literal["best", "new", "old"] = "best",
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    focus: list[int] = Query(default=[], max_length=20),
    full: list[int] = Query(default=[], max_length=20),
):
    return comments.comment_tree(db, post_id, viewer, sort, limit, offset, focus, full)


@router.post(
    "/posts/{post_id}/comments",
    response_model=s.CommentOut,
    status_code=201,
    dependencies=[Depends(by_user("comment", 30, 60))],
)
def create_comment(
    post_id: int,
    data: s.CommentCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return presenters.comment_out(db, comments.create_comment(db, user, post_id, data), user)


@router.patch("/comments/{comment_id}", response_model=s.CommentOut)
def edit_comment(
    comment_id: int,
    data: s.CommentUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return presenters.comment_out(db, comments.edit_comment(db, user, comment_id, data), user)


@router.delete("/comments/{comment_id}", status_code=204)
def delete_comment(
    comment_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    comments.delete_comment(db, user, comment_id)


@router.put("/comments/{comment_id}/vote", response_model=s.VoteOut)
def vote_comment(
    comment_id: int,
    data: s.VoteIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    score, mine = comments.vote_comment(db, user, comment_id, data.value)
    return s.VoteOut(score=score, my_vote=mine)
