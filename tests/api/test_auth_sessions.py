from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse, parse_qs

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, update
from sqlalchemy.orm import sessionmaker

from app.api.deps import get_db
from app.core.database import Base
from app.main import app, create_app
from app.models import PasswordReset
from app.services import mail
from tests.helpers import signup

AUTH = "/api/v1/auth"
CSRF = {"X-KLK-CSRF": "1", "Origin": "http://localhost:3000"}


def login(client, password="clave-segura-1"):
    r = client.post(AUTH + "/token", data={"username": "legacy", "password": password})
    assert r.status_code == 200
    assert set(r.json()) == {"access_token", "token_type"}
    return {"Authorization": "Bearer " + r.json()["access_token"]}


def test_rotation_logout_and_independent_sessions(client):
    a = signup(client, "legacy")
    old = client.cookies.get("klk_refresh")
    rotated = client.post(AUTH + "/refresh", headers=CSRF)
    assert rotated.status_code == 200
    current = client.cookies.get("klk_refresh")
    assert old != current
    client.cookies.clear()
    client.cookies.set("klk_refresh", old)
    assert client.post(AUTH + "/refresh", headers=CSRF).status_code == 401
    client.cookies.clear()
    b = login(client)
    other = client.cookies.get("klk_refresh")
    client.cookies.clear()
    client.cookies.set("klk_refresh", current)
    assert client.post(AUTH + "/logout", headers=CSRF).status_code == 204
    assert client.get("/api/v1/users/me", headers=a).status_code == 401
    assert client.get("/api/v1/users/me", headers=b).status_code == 200
    client.cookies.clear()
    client.cookies.set("klk_refresh", current)
    assert client.post(AUTH + "/refresh", headers=CSRF).status_code == 401
    client.cookies.clear()
    client.cookies.set("klk_refresh", other)
    assert client.post(AUTH + "/refresh", headers=CSRF).status_code == 200


def test_password_change_failure_preserves_sessions_and_success_revokes_all(client):
    a = signup(client, "legacy")
    b = login(client)
    raw = client.cookies.get("klk_refresh")
    assert client.patch(AUTH + "/change-password", headers=a, json={"old_password": "wrong", "new_password": "new-password"}).status_code == 400
    assert client.get("/api/v1/users/me", headers=b).status_code == 200
    assert client.patch(AUTH + "/change-password", headers=a, json={"old_password": "clave-segura-1", "new_password": "new-password"}).status_code == 204
    for h in (a, b):
        assert client.get("/api/v1/users/me", headers=h).status_code == 401
    client.cookies.set("klk_refresh", raw)
    assert client.post(AUTH + "/refresh", headers=CSRF).status_code == 401
    assert client.post(AUTH + "/token", data={"username": "legacy", "password": "clave-segura-1"}).status_code == 401
    login(client, "new-password")


def recovery(client, monkeypatch):
    delivered = []
    monkeypatch.setattr(mail, "send_password_reset", lambda recipient, link: delivered.append((recipient, link)))
    known = client.post(AUTH + "/forgot-password", json={"email": "legacy@example.com"})
    unknown = client.post(AUTH + "/forgot-password", json={"email": "unknown@example.com"})
    assert known.status_code == unknown.status_code == 202
    assert known.json() == unknown.json()
    assert len(delivered) == 1
    recipient, link = delivered[0]
    assert recipient == "legacy@example.com"
    assert link.startswith("http://localhost:3000/reset-password#token=")
    token = parse_qs(urlparse(link).fragment)["token"][0]
    assert token not in known.text
    return token


def test_recovery_single_use_and_wrong_purpose(client, monkeypatch):
    h = signup(client, "legacy")
    raw = client.cookies.get("klk_refresh")
    token = recovery(client, monkeypatch)
    for invalid in (raw, h["Authorization"].split()[1], "reset_bad"):
        assert client.post(AUTH + "/reset-password", json={"token": invalid, "new_password": "new-password"}).status_code == 400
    body = {"token": token, "new_password": "new-password"}
    assert client.post(AUTH + "/reset-password", json=body).status_code == 200
    assert client.post(AUTH + "/reset-password", json=body).status_code == 400
    assert client.get("/api/v1/users/me", headers=h).status_code == 401
    assert client.post(AUTH + "/refresh", headers=CSRF).status_code == 401
    login(client, "new-password")


def test_cookie_csrf_and_cors(client):
    signup(client, "legacy")
    r = client.post(AUTH + "/token", data={"username": "legacy", "password": "clave-segura-1"}, headers={"Origin": "http://localhost:3000"})
    assert "HttpOnly" in r.headers["set-cookie"] and "SameSite=lax" in r.headers["set-cookie"]
    assert r.headers["access-control-allow-credentials"] == "true"
    assert client.post(AUTH + "/refresh").status_code == 403
    assert client.post(AUTH + "/refresh", headers={**CSRF, "Origin": "https://evil.example"}).status_code == 403
    assert client.post(AUTH + "/token", headers={"Origin": "https://evil.example"}, data={"username": "legacy", "password": "clave-segura-1"}).status_code == 403
    assert client.post(AUTH + "/refresh", headers=CSRF).status_code == 200


@pytest.fixture
def durable(client, tmp_path):
    url = "sqlite:///" + (tmp_path / "auth.db").as_posix()
    engine = create_engine(url, connect_args={"check_same_thread": False, "timeout": 15})
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    def override():
        with factory() as db:
            yield db
    app.dependency_overrides[get_db] = override
    yield client, factory, override, engine
    engine.dispose()


def test_concurrent_reset_and_expiry(durable, monkeypatch):
    client, factory, _, _ = durable
    signup(client, "legacy")
    token = recovery(client, monkeypatch)
    with factory() as db:
        db.execute(update(PasswordReset).values(expires_at=0))
        db.commit()
    assert client.post(AUTH + "/reset-password", json={"token": token, "new_password": "new-password"}).status_code == 400
    token = recovery(client, monkeypatch)
    # No lifespan: each request has its own DB connection, same durable SQLite file.
    def reset(password):
        c = TestClient(app)
        return c.post(AUTH + "/reset-password", json={"token": token, "new_password": password}).status_code
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(reset, ["password-one", "password-two"]))
    assert sorted(results) == [200, 400]
    winning = "password-one" if results[0] == 200 else "password-two"
    login(client, winning)


def test_rotated_refresh_rejected_by_new_app_and_connection(durable):
    client, _, override, engine = durable
    signup(client, "legacy")
    old = client.cookies.get("klk_refresh")
    assert client.post(AUTH + "/refresh", headers=CSRF).status_code == 200
    current = client.cookies.get("klk_refresh")
    engine.dispose()
    restarted = create_app()
    restarted.dependency_overrides[get_db] = override
    c = TestClient(restarted)
    c.cookies.set("klk_refresh", old)
    assert c.post(AUTH + "/refresh", headers=CSRF).status_code == 401
    c.cookies.clear()
    c.cookies.set("klk_refresh", current)
    assert c.post(AUTH + "/refresh", headers=CSRF).status_code == 200


def test_smtp_delivery_link_and_next_login(client, monkeypatch):
    from threading import Thread
    from tests.local_mailbox import Inbox
    from app.core.config import settings
    inbox = Inbox(("127.0.0.1", 0))
    worker = Thread(target=inbox.serve_forever, daemon=True)
    worker.start()
    monkeypatch.setattr(settings, "smtp_host", "127.0.0.1")
    monkeypatch.setattr(settings, "smtp_port", inbox.server_address[1])
    monkeypatch.setattr(settings, "smtp_username", "")
    monkeypatch.setattr(settings, "smtp_starttls", False)
    try:
        signup(client, "legacy")
        assert client.post(AUTH + "/forgot-password", json={"email": "legacy@example.com"}).status_code == 202
        assert len(inbox.messages) == 1
        message = inbox.messages[0]
        assert message['To'] == 'legacy@example.com'
        link = next(line for line in message.get_content().splitlines() if line.startswith('http'))
        token = parse_qs(urlparse(link).fragment)['token'][0]
        assert client.post(AUTH + "/reset-password", json={"token": token, "new_password": "smtp-new-password"}).status_code == 200
        login(client, "smtp-new-password")
    finally:
        inbox.shutdown()
        inbox.server_close()
        worker.join()


def test_mail_failure_does_not_enumerate_accounts(client, monkeypatch):
    signup(client, "legacy")
    def fail(*args):
        raise OSError('SMTP unavailable')
    monkeypatch.setattr(mail, 'send_password_reset', fail)
    a = client.post(AUTH + '/forgot-password', json={'email': 'legacy@example.com'})
    b = client.post(AUTH + '/forgot-password', json={'email': 'absent@example.com'})
    assert a.status_code == b.status_code == 202
    assert a.json() == b.json()


def test_expired_access_refreshes_and_validation_never_echoes_secrets(client, monkeypatch):
    from app.core.config import settings
    signup(client, 'legacy')
    monkeypatch.setattr(settings, 'access_token_expire_minutes', -1)
    expired = login(client)
    assert client.get('/api/v1/users/me', headers=expired).status_code == 401
    monkeypatch.setattr(settings, 'access_token_expire_minutes', 15)
    renewed = client.post(AUTH + '/refresh', headers=CSRF)
    assert renewed.status_code == 200
    assert client.get('/api/v1/users/me', headers={'Authorization': 'Bearer ' + renewed.json()['access_token']}).status_code == 200
    r = client.post(AUTH + '/reset-password', json={'token': 'secret-token-' * 100, 'new_password': 'Q7!z'})
    assert r.status_code == 422
    assert 'secret-token-' not in r.text and 'Q7!z' not in r.text


def test_only_one_concurrent_refresh_wins(durable):
    client, _, _, _ = durable
    signup(client, 'legacy')
    raw = client.cookies.get('klk_refresh')
    def refresh(_):
        c = TestClient(app)
        c.cookies.set('klk_refresh', raw)
        return c.post(AUTH + '/refresh', headers=CSRF).status_code
    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(refresh, range(2))) == [200, 401]


def test_sensitive_routes_rate_limited(client, monkeypatch):
    from app.core.config import settings
    monkeypatch.setattr(settings, 'rate_limit_enabled', True)
    for _ in range(5):
        assert client.post(AUTH + '/forgot-password', json={'email': 'absent@example.com'}).status_code == 202
    assert client.post(AUTH + '/forgot-password', json={'email': 'absent@example.com'}).status_code == 429


def test_recovery_without_mail_server_in_production_does_not_promise_an_email(client, monkeypatch):
    from app.core.config import settings

    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "smtp_host", "localhost")
    reply = client.post(AUTH + "/forgot-password", json={"email": "cualquiera@example.com"})
    assert reply.status_code == 202
    assert "todavía no está disponible" in reply.json()["message"]
