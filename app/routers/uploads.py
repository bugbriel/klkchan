import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile

from .. import models as m
from .. import schemas as s
from ..config import settings
from ..deps import get_current_user
from ..ratelimit import by_user

router = APIRouter(tags=["archivos"])

# Se valida por firma de bytes (no por la extensión ni el Content-Type que manda el cliente).
SIGNATURES = [
    (b"\x89PNG\r\n\x1a\n", "png"),
    (b"\xff\xd8\xff", "jpg"),
    (b"GIF87a", "gif"),
    (b"GIF89a", "gif"),
]


def detect_ext(head: bytes) -> str | None:
    for sig, ext in SIGNATURES:
        if head.startswith(sig):
            return ext
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "webp"
    return None


@router.post(
    "/uploads",
    response_model=s.UploadOut,
    status_code=201,
    dependencies=[Depends(by_user("upload", 20, 60))],
)
async def upload_image(file: UploadFile, user: m.User = Depends(get_current_user)):
    data = await file.read(settings.max_upload_bytes + 1)
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(413, "La imagen supera el tamaño máximo")
    ext = detect_ext(data[:16])
    if ext is None:
        raise HTTPException(415, "Formato no permitido (usa PNG, JPG, GIF o WEBP)")
    folder = Path(settings.upload_dir)
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}.{ext}"
    (folder / name).write_bytes(data)
    return s.UploadOut(url=f"/media/{name}")
