from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_current_user, get_db
from app.models import User
from app.services import notifications

router = APIRouter(prefix="/notifications", tags=["notificaciones"])


@router.get("", response_model=list[s.NotificationOut])
def list_notifications(
    unread_only: bool = False,
    limit: int = 30,
    offset: int = 0,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return notifications.list_notifications(db, user, unread_only, limit, offset)


@router.get("/unread-count")
def unread_count(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"count": notifications.unread_count(db, user)}


@router.post("/read", status_code=204)
def read_all(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    notifications.mark_all_read(db, user)


@router.post("/{notification_id}/read", status_code=204)
def read_one(
    notification_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    notifications.mark_read(db, user, notification_id)
