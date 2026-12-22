"""Feed personalizado y medición de lectura (requieren sesión)."""
from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_current_user, get_db
from app.api.rate_limits import by_user
from app.models import User
from app.services import presenters, recommend

router = APIRouter(tags=["para ti"])


class ReadIn(BaseModel):
    post_id: int = Field(ge=1, le=2_147_483_647)
    ms: int = Field(ge=1, le=recommend.MAX_MS)


class ReadsIn(BaseModel):
    reads: list[ReadIn] = Field(min_length=1, max_length=50)


@router.post("/reads", status_code=204, dependencies=[Depends(by_user("reads", 30, 60))])
def record_reads(data: ReadsIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    recommend.record(db, user, [(r.post_id, r.ms) for r in data.reads])
    return Response(status_code=204)


@router.delete("/reads", status_code=204)
def forget_reads(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    recommend.forget(db, user)
    return Response(status_code=204)


@router.get("/timelines/for-you", response_model=list[s.PostOut])
def for_you(
    limit: int = 20,
    offset: int = 0,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return presenters.posts_out(db, recommend.for_you(db, user, limit, offset), user)
