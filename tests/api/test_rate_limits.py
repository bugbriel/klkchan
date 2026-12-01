import pytest

from app.core import ratelimit
from app.core.config import settings
from tests.helpers import API, signup


@pytest.fixture()
def limited(monkeypatch):
    monkeypatch.setattr(settings, "rate_limit_enabled", True)
    ratelimit.reset()


def test_login_rate_limit(client, limited):
    ok = client.post(
        f"{API}/auth/register", json={"username": "limitado", "email": "l@example.com", "password": "clave-segura-1"}
    )
    assert ok.status_code == 201
    codes = [
        client.post(f"{API}/auth/token", data={"username": "limitado", "password": "mala"}).status_code
        for _ in range(12)
    ]
    assert codes[:10] == [401] * 10 and codes[10] == 429
    r = client.post(f"{API}/auth/token", data={"username": "limitado", "password": "mala"})
    assert r.status_code == 429 and int(r.headers["Retry-After"]) >= 1


def test_register_rate_limit(client, limited):
    codes = [
        client.post(
            f"{API}/auth/register",
            json={"username": f"user{i}", "email": f"u{i}@example.com", "password": "clave-segura-1"},
        ).status_code
        for i in range(7)
    ]
    assert codes == [201] * 5 + [429] * 2


def test_post_rate_limit_is_per_user(client, limited):
    a = signup(client, "spammer")
    b = signup(client, "normal")
    results = [
        client.post(f"{API}/communities/noticias/posts", headers=a, json={"title": f"Spam {i}"}).status_code
        for i in range(12)
    ]
    assert results[:10] == [201] * 10 and results[10:] == [429, 429]
    assert client.post(f"{API}/communities/noticias/posts", headers=b, json={"title": "Normal"}).status_code == 201


def test_security_headers(client):
    r = client.get("/health")
    assert r.headers["X-Content-Type-Options"] == "nosniff"
    assert "Referrer-Policy" in r.headers
