from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import get_current_user
from ..services import can_moderate

router = APIRouter(tags=["moderación"])


def _report(db: Session, user: m.User, target_type: str, target_id: int, community_id: int, reason: str):
    dup = db.scalar(
        select(m.Report.id).where(
            m.Report.reporter_id == user.id,
            m.Report.target_type == target_type,
            m.Report.target_id == target_id,
        )
    )
    if dup:
        raise HTTPException(409, "Ya denunciaste esto")
    r = m.Report(
        reporter_id=user.id,
        community_id=community_id,
        target_type=target_type,
        target_id=target_id,
        reason=reason,
    )
    db.add(r)
    db.commit()
    return r


@router.post("/posts/{post_id}/report", response_model=s.ReportOut, status_code=201)
def report_post(
    post_id: int,
    data: s.ReportCreate,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = db.get(m.Post, post_id)
    if not post:
        raise HTTPException(404, "Publicación no encontrada")
    return _report(db, user, "post", post.id, post.community_id, data.reason)


@router.post("/comments/{comment_id}/report", response_model=s.ReportOut, status_code=201)
def report_comment(
    comment_id: int,
    data: s.ReportCreate,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    comment = db.get(m.Comment, comment_id)
    if not comment:
        raise HTTPException(404, "Comentario no encontrado")
    post = db.get(m.Post, comment.post_id)
    return _report(db, user, "comment", comment.id, post.community_id, data.reason)


@router.get("/communities/{slug}/reports", response_model=list[s.ReportOut])
def list_reports(
    slug: str,
    status: Literal["open", "removed", "dismissed"] = "open",
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Solo moderadores. No se expone quién denunció."""
    c = db.scalar(select(m.Community).where(m.Community.slug == slug.lower()))
    if not c:
        raise HTTPException(404, "Comunidad no encontrada")
    if not can_moderate(db, user, c.id):
        raise HTTPException(403, "Solo moderadores")
    return db.scalars(
        select(m.Report)
        .where(m.Report.community_id == c.id, m.Report.status == status)
        .order_by(m.Report.id.desc())
    ).all()


@router.post("/reports/{report_id}/resolve", response_model=s.ReportOut)
def resolve_report(
    report_id: int,
    data: s.ReportResolve,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    r = db.get(m.Report, report_id)
    if not r:
        raise HTTPException(404, "Denuncia no encontrada")
    if not can_moderate(db, user, r.community_id):
        raise HTTPException(403, "Solo moderadores")
    if data.action == "remove":
        target = db.get(m.Post if r.target_type == "post" else m.Comment, r.target_id)
        if target:
            target.deleted = True
        r.status = "removed"
    else:
        r.status = "dismissed"
    db.commit()
    return r
