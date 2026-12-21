from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_current_user, get_db
from app.models import User
from app.services import admin

router = APIRouter(prefix="/admin", tags=["administración"])


@router.get("/overview", response_model=s.AdminOverview, summary="Resumen del sitio (solo administradores)")
def overview(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    admin.require_site_admin(user)
    return admin.overview(db)
