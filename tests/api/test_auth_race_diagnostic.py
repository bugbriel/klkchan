"""BUG-AUTH-002: isolated, deterministic ordering diagnostics; no secrets in output."""
from fastapi.testclient import TestClient
from copy import copy
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker

from app.api.deps import get_db
from app.core.database import Base
from app.core.config import settings
from app.core.security import access_payload, create_access_token
from app.main import app
from app.models import AuthSession
from tests.helpers import signup
import pytest

AUTH = "/api/v1/auth"
CSRF = {"X-KLK-CSRF": "1", "Origin": "http://localhost:3000"}


@pytest.fixture
def isolated(tmp_path):
    engine = create_engine("sqlite:///" + (tmp_path / "race.db").as_posix(), connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    def db_override():
        with factory() as db:
            yield db
    app.dependency_overrides[get_db] = db_override
    clients = [TestClient(app), TestClient(app)]
    yield clients, factory
    for client in clients:
        client.close()
    app.dependency_overrides.pop(get_db, None)
    engine.dispose()


def count(factory):
    with factory() as db:
        return db.scalar(select(func.count()).select_from(AuthSession))


def copy_cookie(source, target):
    target.cookies.clear()
    for cookie in source.cookies.jar:
        if cookie.name == "klk_refresh":
            target.cookies.jar.set_cookie(copy(cookie))


def test_normal_revocation_removes_record_and_access(isolated):
    (a, _), factory = isolated
    auth = signup(a, "race_normal")
    assert count(factory) == 1
    assert a.post(AUTH + "/logout", headers=CSRF).status_code == 204
    assert count(factory) == 0
    assert a.get("/api/v1/users/me", headers=auth).status_code == 401
    assert a.post(AUTH + "/refresh", headers=CSRF).status_code == 401


def test_logout_with_rotated_cookie_revokes_session(isolated):
    (a, b), factory = isolated
    auth = signup(a, "race_rotated")
    copy_cookie(a, b)
    assert b.post(AUTH + "/refresh", headers=CSRF).status_code == 200
    copy_cookie(b, a)
    assert a.post(AUTH + "/logout", headers=CSRF).status_code == 204
    assert count(factory) == 0
    assert a.get("/api/v1/users/me", headers=auth).status_code == 401
    assert b.post(AUTH + "/refresh", headers=CSRF).status_code == 401


def test_stale_logout_after_rotation_revokes_authenticated_session(isolated):
    (a, b), factory = isolated
    original_auth = signup(a, "race_stale")
    copy_cookie(a, b)  # A's request carries the cookie captured before rotation.
    rotated = b.post(AUTH + "/refresh", headers=CSRF)  # Commit before A's logout.
    assert rotated.status_code == 200
    late_auth = {"Authorization": "Bearer " + rotated.json()["access_token"]}
    assert a.post(AUTH + "/logout", headers={**CSRF, **original_auth}).status_code == 204
    assert count(factory) == 0
    assert a.get("/api/v1/users/me", headers=original_auth).status_code == 401
    assert b.get("/api/v1/users/me", headers=late_auth).status_code == 401
    assert b.post(AUTH + "/refresh", headers=CSRF).status_code == 401


def test_independent_session_survives_valid_logout(isolated):
    (a, b), factory = isolated
    old = signup(a, "race_independent")
    login = b.post(AUTH + "/token", data={"username": "race_independent", "password": "clave-segura-1"})
    assert login.status_code == 200
    newer = {"Authorization": "Bearer " + login.json()["access_token"]}
    assert count(factory) == 2
    assert a.post(AUTH + "/logout", headers=CSRF).status_code == 204
    assert count(factory) == 1
    assert a.get("/api/v1/users/me", headers=old).status_code == 401
    assert b.get("/api/v1/users/me", headers=newer).status_code == 200


def test_two_simultaneous_logouts_revoke_once(isolated):
    (a, b), factory = isolated
    auth = signup(a, "race_both")
    copy_cookie(a, b)
    barrier = Barrier(2)
    def close(client):
        barrier.wait(timeout=10)
        return client.post(AUTH + "/logout", headers={**CSRF, **auth}).status_code
    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(close, (a, b)))
    assert results == [204, 204]
    assert count(factory) == 0
    assert a.get("/api/v1/users/me", headers=auth).status_code == 401


def test_new_login_after_revocation_is_independent(isolated):
    (a, b), factory = isolated
    old = signup(a, "race_new_login")
    copy_cookie(a, b)
    assert a.post(AUTH + "/logout", headers=CSRF).status_code == 204
    assert b.post(AUTH + "/refresh", headers=CSRF).status_code == 401
    login = a.post(AUTH + "/token", data={"username": "race_new_login", "password": "clave-segura-1"})
    assert login.status_code == 200
    new = {"Authorization": "Bearer " + login.json()["access_token"]}
    assert count(factory) == 1
    assert a.get("/api/v1/users/me", headers=old).status_code == 401
    assert a.get("/api/v1/users/me", headers=new).status_code == 200


def test_legacy_stale_cookie_is_not_misreported_as_revoked(isolated):
    (a, b), factory = isolated
    auth = signup(a, "race_legacy")
    copy_cookie(a, b)
    assert b.post(AUTH + "/refresh", headers=CSRF).status_code == 200
    assert a.post(AUTH + "/logout", headers=CSRF).status_code == 409
    assert count(factory) == 1
    assert a.get("/api/v1/users/me", headers=auth).status_code == 200


def test_mismatched_cookie_and_access_preserve_both_sessions(isolated):
    (a, b), factory = isolated
    original = signup(a, "race_mismatch")
    login = b.post(AUTH + "/token", data={"username": "race_mismatch", "password": "clave-segura-1"})
    assert login.status_code == 200
    other = {"Authorization": "Bearer " + login.json()["access_token"]}
    assert b.post(AUTH + "/logout", headers={**CSRF, **original}).status_code == 409
    assert count(factory) == 2
    assert a.get("/api/v1/users/me", headers=original).status_code == 200
    assert b.get("/api/v1/users/me", headers=other).status_code == 200


def test_expired_access_is_unconfirmed_without_revoking_cookie_session(isolated, monkeypatch):
    (a, _), factory = isolated
    auth = signup(a, "race_expired")
    payload = access_payload(auth["Authorization"].split(" ", 1)[1])
    monkeypatch.setattr(settings, "access_token_expire_minutes", -1)
    expired = create_access_token(int(payload["sub"]), payload["sid"])
    assert a.post(AUTH + "/logout", headers={**CSRF, "Authorization": "Bearer " + expired}).status_code == 409
    assert count(factory) == 1
    assert a.get("/api/v1/users/me", headers=auth).status_code == 200
    assert a.post(AUTH + "/logout", headers=CSRF).status_code == 204
    assert count(factory) == 0
    assert a.get("/api/v1/users/me", headers=auth).status_code == 401
