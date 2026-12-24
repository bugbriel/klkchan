import zlib

from app.core.config import settings
from tests.helpers import API, signup

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


def test_upload_validates_real_image_bytes(client, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    h = signup(client, "fotografo")

    r = client.post(f"{API}/uploads", headers=h, files={"file": ("a.png", PNG, "image/png")})
    assert r.status_code == 201
    name = r.json()["url"].removeprefix("/media/")
    assert name.endswith(".png") and (tmp_path / name).exists()

    # contenido que no es imagen, aunque diga ser PNG
    bad = client.post(
        f"{API}/uploads", headers=h, files={"file": ("x.png", b"<script>alert(1)</script>", "image/png")}
    )
    assert bad.status_code == 415


def test_upload_requires_login_and_respects_size_limit(client, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    h = signup(client, "fotografo")
    assert client.post(f"{API}/uploads", files={"file": ("a.png", PNG, "image/png")}).status_code == 401
    monkeypatch.setattr(settings, "max_upload_bytes", 10)
    assert client.post(f"{API}/uploads", headers=h, files={"file": ("a.png", PNG, "image/png")}).status_code == 413


def _segment(marker: int, payload: bytes) -> bytes:
    return bytes([0xFF, marker]) + (len(payload) + 2).to_bytes(2, "big") + payload


def _png_chunk(kind: bytes, data: bytes) -> bytes:
    return len(data).to_bytes(4, "big") + kind + data + zlib.crc32(kind + data).to_bytes(4, "big")


def test_photos_lose_their_location_but_keep_their_orientation(client, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    h = signup(client, "fotografo")

    # EXIF con orientación 6 (foto de teléfono girada) y una "ubicación" que no debe salir.
    tiff = b"II*\x00\x08\x00\x00\x00\x01\x00\x12\x01\x03\x00\x01\x00\x00\x00\x06\x00\x00\x00\x00\x00\x00\x00"
    scan = _segment(0xDA, b"\x01\x01\x00\x00\x3f\x00") + b"\x12\xff\x00\x34\xff\xd0\x56"
    jpeg = (b"\xff\xd8" + _segment(0xE0, b"JFIF\x00") + _segment(0xE1, b"Exif\x00\x00" + tiff + b"GPS-18.47,-69.89")
            + _segment(0xFE, b"comentario GPS-oculto") + _segment(0xDB, b"\x00" * 65) + scan + b"\xff\xd9" + b"GPS-al-final")
    png = (b"\x89PNG\r\n\x1a\n" + _png_chunk(b"IHDR", b"\x00" * 13) + _png_chunk(b"eXIf", b"GPS-18.47")
           + _png_chunk(b"tEXt", b"Location\x00GPS") + _png_chunk(b"IDAT", b"pix") + _png_chunk(b"IEND", b""))
    body = b"VP8X" + (10).to_bytes(4, "little") + bytes([0x0C]) + b"\x00" * 9 + b"VP8 " + (4).to_bytes(4, "little") + b"pixl" + b"EXIF" + (3).to_bytes(4, "little") + b"GPS\x00"
    webp = b"RIFF" + (len(body) + 4).to_bytes(4, "little") + b"WEBP" + body

    saved = {}
    for name, data in (("a.jpg", jpeg), ("a.png", png), ("a.webp", webp)):
        r = client.post(f"{API}/uploads", headers=h, files={"file": (name, data, "image/jpeg")})
        assert r.status_code == 201, r.text
        saved[name] = (tmp_path / r.json()["url"].removeprefix("/media/")).read_bytes()

    for name, data in saved.items():
        assert b"GPS" not in data, name
    assert b"\x01\x12\x00\x03\x00\x00\x00\x01\x00\x06" in saved["a.jpg"]  # orientación 6
    assert saved["a.jpg"].endswith(scan + b"\xff\xd9")
    assert saved["a.png"] == png.replace(_png_chunk(b"eXIf", b"GPS-18.47"), b"").replace(_png_chunk(b"tEXt", b"Location\x00GPS"), b"")
    assert saved["a.webp"][20] == 0 and int.from_bytes(saved["a.webp"][4:8], "little") == len(saved["a.webp"]) - 8
