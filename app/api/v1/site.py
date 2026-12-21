from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_db
from app.services import site_settings

router = APIRouter(prefix="/site", tags=["sitio"])


@router.get("", response_model=s.SitePublic, summary="Datos públicos del sitio")
def site(db: Session = Depends(get_db)):
    return site_settings.get(db).model_dump()
