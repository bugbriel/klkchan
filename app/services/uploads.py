import uuid
from pathlib import Path

from app.core.config import settings
from app.core.errors import PayloadTooLarge, UnsupportedMedia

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


def save_image(data: bytes) -> str:
    """Valida y guarda la imagen con un nombre aleatorio. Devuelve su URL pública (`/media/...`)."""
    if len(data) > settings.max_upload_bytes:
        raise PayloadTooLarge("La imagen supera el tamaño máximo")
    ext = detect_ext(data[:16])
    if ext is None:
        raise UnsupportedMedia("Formato no permitido (usa PNG, JPG, GIF o WEBP)")
    folder = Path(settings.upload_dir)
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}.{ext}"
    (folder / name).write_bytes(data)
    return f"/media/{name}"
