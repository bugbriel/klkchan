from datetime import timedelta

import jwt

from app.core import ratelimit
from app.core.clock import utcnow
from app.core.config import settings
from app.core.security import (
    create_access_token,
    decode_token,
    hash_password,
    pseudonym,
    verify_password,
)
from app.services.uploads import detect_ext


def test_password_hashing_roundtrip():
    h = hash_password("clave-segura-1")
    assert h != "clave-segura-1" and verify_password("clave-segura-1", h)
    assert not verify_password("otra", h)


def test_token_roundtrip_and_garbage():
    claims = decode_token(create_access_token(42, "abc"))
    assert (claims.user_id, claims.sid) == (42, "abc")
    assert decode_token("basura") is None


def test_token_without_session_id_or_expired_is_rejected(monkeypatch):
    exp = utcnow() + timedelta(minutes=5)
    old = jwt.encode({"sub": "42", "exp": exp}, settings.secret_key, "HS256")
    assert decode_token(old) is None
    monkeypatch.setattr(settings, "access_token_expire_minutes", -1)
    assert decode_token(create_access_token(42, "abc")) is None


def test_pseudonym_is_stable_per_thread_and_differs_between_threads():
    assert pseudonym(1, 10) == pseudonym(1, 10)
    assert pseudonym(1, 10) != pseudonym(1, 11)
    assert pseudonym(1, 10) != pseudonym(2, 10)
    assert pseudonym(1, 10).startswith("Anon-")


def test_detect_image_formats_by_signature():
    assert detect_ext(b"\x89PNG\r\n\x1a\n" + b"0" * 8) == "png"
    assert detect_ext(b"\xff\xd8\xff\xe0" + b"0" * 8) == "jpg"
    assert detect_ext(b"GIF89a" + b"0" * 8) == "gif"
    assert detect_ext(b"RIFF\x00\x00\x00\x00WEBP") == "webp"
    assert detect_ext(b"<script>alert(1)</script>") is None


def test_ratelimit_counts_per_key(monkeypatch):
    monkeypatch.setattr(settings, "rate_limit_enabled", True)
    ratelimit.reset()
    assert [ratelimit.hit(("x", 1), 3, 60) for _ in range(3)] == [None, None, None]
    assert ratelimit.hit(("x", 1), 3, 60) >= 1  # cuarto intento: bloqueado
    assert ratelimit.hit(("x", 2), 3, 60) is None  # otra clave no se ve afectada
