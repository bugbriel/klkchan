from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import get_current_user

router = APIRouter(prefix="/notifications", tags=["notificaciones"])


@router.get("", response_model=list[s.NotificationOut])
def list_notifications(
    unread_only: bool = False,
    limit: int = 30,
    offset: int = 0,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(m.Notification).where(m.Notification.user_id == user.id)
    if unread_only:
        stmt = stmt.where(m.Notification.read.is_(False))
    stmt = stmt.order_by(m.Notification.id.desc()).limit(min(limit, 100)).offset(offset)
    return db.scalars(stmt).all()


@router.get("/unread-count")
def unread_count(user: m.User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.scalar(
        select(func.count(m.Notification.id)).where(
            m.Notification.user_id == user.id, m.Notification.read.is_(False)
        )
    )
    return {"count": n or 0}


@router.post("/read", status_code=204)
def read_all(user: m.User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.execute(
        update(m.Notification)
        .where(m.Notification.user_id == user.id, m.Notification.read.is_(False))
        .values(read=True)
    )
    db.commit()


@router.post("/{notification_id}/read", status_code=204)
def read_one(
    notification_id: int, user: m.User = Depends(get_current_user), db: Session = Depends(get_db)
):
    n = db.get(m.Notification, notification_id)
    if not n or n.user_id != user.id:
        raise HTTPException(404, "Notificación no encontrada")
    n.read = True
    db.commit()
