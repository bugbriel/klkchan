import inspect
from unittest.mock import create_autospec

import pytest
import vercel.blob.sync

from app.core.config import settings
from app.core.errors import UnsupportedMedia
from app.schemas.post import PostCreate
from app.services.uploads import save_image

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 16
JPG = b"\xff\xd8\xff" + b"0" * 16
BLOB_URL = "https://store123.public.blob.vercel-storage.com/uploads/abc.png"


@pytest.fixture()
def put_blob(monkeypatch):
    """Sustituye put_blob respetando su firma real: nunca toca la red."""
    mock = create_autospec(vercel.blob.sync.put_blob)
    mock.return_value.url = BLOB_URL
    monkeypatch.setattr(vercel.blob.sync, "put_blob", mock)
    return mock


@pytest.fixture(autouse=True)
def _storage(monkeypatch, tmp_path):
    """Aísla la configuración del .env y del entorno de quien ejecuta los tests."""
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.setattr(settings, "blob_read_write_token", "")
    monkeypatch.setattr(settings, "blob_store_id", "")
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path / "uploads"))


@pytest.mark.parametrize("setting", ["blob_read_write_token", "blob_store_id"])
@pytest.mark.parametrize(
    ("data", "ext", "content_type"), [(PNG, "png", "image/png"), (JPG, "jpg", "image/jpeg")]
)
def test_blob_upload(monkeypatch, tmp_path, put_blob, setting, data, ext, content_type):
    monkeypatch.setattr(settings, setting, "fake-value")
    monkeypatch.setenv("VERCEL", "1")

    assert save_image(data) == BLOB_URL

    put_blob.assert_called_once()
    pathname, body = put_blob.call_args.args
    assert pathname.startswith("uploads/") and pathname.endswith(f".{ext}")
    assert len(pathname) == len("uploads/") + 32 + 1 + len(ext)
    assert body == data
    assert put_blob.call_args.kwargs == {"access": "public", "content_type": content_type}
    inspect.signature(vercel.blob.sync.put_blob).bind(pathname, body, **put_blob.call_args.kwargs)
    assert not (tmp_path / "uploads").exists()


def test_local_fallback(tmp_path, put_blob):
    url = save_image(PNG)

    assert url.startswith("/media/") and url.endswith(".png")
    assert (tmp_path / "uploads" / url.removeprefix("/media/")).read_bytes() == PNG
    put_blob.assert_not_called()


def test_serverless_without_blob(monkeypatch, tmp_path, put_blob):
    monkeypatch.setenv("VERCEL", "1")

    with pytest.raises(UnsupportedMedia, match="Vercel Blob"):
        save_image(PNG)

    assert not (tmp_path / "uploads").exists()
    put_blob.assert_not_called()


def test_post_accepts_blob_url():
    assert PostCreate(title="Foto", image_url=BLOB_URL).image_url == BLOB_URL
