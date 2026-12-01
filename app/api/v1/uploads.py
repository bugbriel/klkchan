from fastapi import APIRouter, Depends, UploadFile

from app import schemas as s
from app.api.deps import get_current_user
from app.api.rate_limits import by_user
from app.core.config import settings
from app.models import User
from app.services import uploads

router = APIRouter(tags=["archivos"])


@router.post(
    "/uploads",
    response_model=s.UploadOut,
    status_code=201,
    dependencies=[Depends(by_user("upload", 20, 60))],
)
async def upload_image(file: UploadFile, user: User = Depends(get_current_user)):
    # Se lee un byte de más para detectar archivos que pasan el límite sin cargarlos enteros.
    data = await file.read(settings.max_upload_bytes + 1)
    return s.UploadOut(url=uploads.save_image(data))
