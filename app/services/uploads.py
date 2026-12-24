import logging
import os
import re
import uuid
from pathlib import Path

from app.core.config import settings
from app.core.errors import PayloadTooLarge, StorageUnavailable, UnsupportedMedia
from app.core.image_meta import strip_metadata

log = logging.getLogger(__name__)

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


_NAME = r"[0-9a-f]{32}\.(?:png|jpg|gif|webp)"
_OWN_LOCAL = re.compile(rf"/media/{_NAME}")
_OWN_BLOB = re.compile(rf"https://[a-z0-9]+\.public\.blob\.vercel-storage\.com/uploads/{_NAME}")


def _export_blob_env() -> None:
    """El SDK solo lee variables del sistema; Settings puede haberlas leído de .env."""
    if settings.blob_read_write_token:
        os.environ.setdefault("BLOB_READ_WRITE_TOKEN", settings.blob_read_write_token)
    if settings.blob_store_id:
        os.environ.setdefault("BLOB_STORE_ID", settings.blob_store_id)


def _save_to_blob(name: str, data: bytes, ext: str) -> str:
    """Vercel Blob (el disco de Vercel no guarda archivos entre ejecuciones)."""
    from vercel.blob.sync import BlobError, put_blob

    _export_blob_env()

    content_type = "image/jpeg" if ext == "jpg" else f"image/{ext}"
    try:
        return put_blob(f"uploads/{name}", data, access="public", content_type=content_type).url
    except BlobError:
        log.exception("Vercel Blob rechazó la subida")
        raise StorageUnavailable("No pudimos guardar la imagen; inténtalo de nuevo") from None


def save_image(data: bytes) -> str:
    """Valida y guarda la imagen con un nombre aleatorio. Devuelve su URL pública."""
    if len(data) > settings.max_upload_bytes:
        raise PayloadTooLarge("La imagen supera el tamaño máximo")
    ext = detect_ext(data[:16])
    if ext is None:
        raise UnsupportedMedia("Formato no permitido (usa PNG, JPG, GIF o WEBP)")
    data = strip_metadata(data, ext)
    name = f"{uuid.uuid4().hex}.{ext}"
    if settings.use_blob:
        return _save_to_blob(name, data, ext)
    if settings.serverless:
        raise UnsupportedMedia("Las imágenes no están configuradas todavía (falta Vercel Blob)")
    folder = Path(settings.upload_dir)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / name).write_bytes(data)
    return f"/media/{name}"


def is_own_upload(url: str) -> bool:
    """Solo imágenes que guardó esta app: nunca se borra nada externo."""
    return bool(_OWN_LOCAL.fullmatch(url) or _OWN_BLOB.fullmatch(url))


def delete_image(url: str) -> None:
    """Borra el archivo. Un fallo se registra y no interrumpe lo que hacía el usuario."""
    if not is_own_upload(url):
        return
    try:
        if url.startswith("/media/"):
            (Path(settings.upload_dir) / url.removeprefix("/media/")).unlink(missing_ok=True)
        elif settings.use_blob:
            from vercel.blob.sync import delete

            _export_blob_env()
            delete([url])
    except Exception:
        log.exception("No se pudo borrar una imagen")
