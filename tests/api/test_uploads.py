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
