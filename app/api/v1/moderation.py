from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_current_user, get_db
from app.models import User
from app.services import moderation

router = APIRouter(tags=["moderación"])


@router.post("/posts/{post_id}/report", response_model=s.ReportOut, status_code=201)
def report_post(
    post_id: int,
    data: s.ReportCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return moderation.report_post(db, user, post_id, data.reason)


@router.post("/comments/{comment_id}/report", response_model=s.ReportOut, status_code=201)
def report_comment(
    comment_id: int,
    data: s.ReportCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return moderation.report_comment(db, user, comment_id, data.reason)


@router.get("/moderation/queue", response_model=list[s.ModReportOut])
def mod_queue(
    status: Literal["open", "removed", "dismissed"] = "open",
    limit: int = 50,
    offset: int = 0,
    community: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return moderation.queue(db, user, status, limit, offset, community)


@router.get("/moderation/stats", response_model=s.ModStats)
def mod_stats(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return moderation.stats(db, user)


@router.get("/communities/{slug}/reports", response_model=list[s.ReportOut])
def list_reports(
    slug: str,
    status: Literal["open", "removed", "dismissed"] = "open",
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return moderation.list_reports(db, user, slug, status)


@router.post("/reports/{report_id}/resolve", response_model=s.ReportOut)
def resolve_report(
    report_id: int,
    data: s.ReportResolve,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return moderation.resolve_report(db, user, report_id, data.action)
