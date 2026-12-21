"""Límites compartidos en la base y borrado de imágenes."""
from sqlalchemy.orm import sessionmaker

from app.core import ratelimit
from app.core.config import settings
from app.api.deps import get_db
from app.main import app
from app.services import uploads
from tests.helpers import API, make_post, signup

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 32


def _post(client, headers, image):
    return make_post(client, headers, "azua", "Con foto", image_url=image)["id"]


def _upload(client, headers):
    r = client.post(f"{API}/uploads", headers=headers, files={"file": ("a.png", PNG, "image/png")})
    assert r.status_code in (200, 201), r.text
    return r.json()["url"]


def test_shared_limit_lives_in_the_database(client, monkeypatch):
    bind = next(app.dependency_overrides[get_db]()).get_bind()
    monkeypatch.setattr(ratelimit, "SessionLocal", sessionmaker(bind=bind))
    monkeypatch.setattr(settings, "rate_limit_enabled", True)
    monkeypatch.setattr(settings, "rate_limit_shared", True)
    assert [ratelimit.hit(("x", "1.2.3.4"), 2, 60) for _ in range(2)] == [None, None]
    ratelimit.reset()  # como otra instancia sin memoria
    assert ratelimit.hit(("x", "1.2.3.4"), 2, 60) >= 1
    assert ratelimit.hit(("x", "5.6.7.8"), 2, 60) is None


def test_author_delete_removes_the_image_only_when_unused(client, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    ana, beto = signup(client, "ana"), signup(client, "beto")
    url = _upload(client, ana)
    file = tmp_path / url.removeprefix("/media/")
    mine, copy = _post(client, ana, url), _post(client, beto, url)
    assert client.delete(f"{API}/posts/{copy}", headers=beto).status_code == 204
    assert file.exists()  # borrar una copia no rompe la publicación original
    assert client.delete(f"{API}/posts/{mine}", headers=ana).status_code == 204
    assert not file.exists()


def test_reported_image_is_kept(client, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    ana, beto = signup(client, "ana"), signup(client, "beto")
    url = _upload(client, ana)
    post = _post(client, ana, url)
    r = client.post(f"{API}/posts/{post}/report", headers=beto, json={"reason": "revisen"})
    assert r.status_code in (200, 201), r.text
    assert client.delete(f"{API}/posts/{post}", headers=ana).status_code == 204
    assert (tmp_path / url.removeprefix("/media/")).exists()


def test_external_urls_are_never_deleted():
    assert not uploads.is_own_upload("https://example.com/uploads/" + "a" * 32 + ".png")
    assert not uploads.is_own_upload("/media/../secreto.png")
    assert uploads.is_own_upload("https://abc123.public.blob.vercel-storage.com/uploads/" + "a" * 32 + ".png")
