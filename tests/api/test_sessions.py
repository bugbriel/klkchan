from datetime import timedelta

from sqlalchemy import update

from app.api.deps import get_db
from app.core.clock import utcnow
from app.main import app
from app.models import UserSession
from tests.helpers import API, signup

PASSWORD = "clave-segura-1"


def _login(client, username="juan_rd", password=PASSWORD):
    r = client.post(f"{API}/auth/token", data={"username": username, "password": password})
    assert r.status_code == 200, r.text
    return r.json()


def _h(tokens):
    return {"Authorization": f"Bearer {tokens['access_token']}"}


def _me(client, tokens):
    return client.get(f"{API}/users/me", headers=_h(tokens)).status_code


def _refresh(client, refresh_token):
    return client.post(f"{API}/auth/refresh", json={"refresh_token": refresh_token})


def _db():
    return next(app.dependency_overrides[get_db]())


def test_login_returns_a_token_pair(client):
    signup(client, "juan_rd")
    t = _login(client)
    assert t["token_type"] == "bearer" and t["expires_in"] > 0
    assert t["refresh_token"] and t["refresh_token"] != t["access_token"]


def test_logout_closes_only_that_session(client):
    signup(client, "juan_rd")
    a, b = _login(client), _login(client)
    assert client.post(f"{API}/auth/logout", headers=_h(a)).status_code == 204
    assert _me(client, a) == 401
    assert _refresh(client, a["refresh_token"]).status_code == 401
    assert _me(client, b) == 200


def test_closed_session_is_a_visitor_on_public_routes(client):
    signup(client, "juan_rd")
    t = _login(client)
    client.post(f"{API}/auth/logout", headers=_h(t))
    r = client.post(f"{API}/communities/noticias/posts", headers=_h(t), json={"title": "x", "body": ""})
    assert r.status_code == 401
    assert client.post(f"{API}/auth/logout", headers=_h(t)).status_code == 401
    assert client.get(f"{API}/timelines/public", headers=_h(t)).status_code == 200


def test_refresh_rotates_and_each_refresh_token_works_once(client):
    signup(client, "juan_rd")
    t = _login(client)
    r = _refresh(client, t["refresh_token"])
    assert r.status_code == 200
    new = r.json()
    assert new["refresh_token"] != t["refresh_token"]
    assert _me(client, new) == 200
    # Segundo uso del token viejo: se cierra la sesión entera, también el par nuevo.
    assert _refresh(client, t["refresh_token"]).status_code == 401
    assert _refresh(client, new["refresh_token"]).status_code == 401
    assert _me(client, new) == 401


def test_reuse_only_closes_the_affected_session(client):
    signup(client, "juan_rd")
    a, b = _login(client), _login(client)
    _refresh(client, a["refresh_token"])
    _refresh(client, a["refresh_token"])
    assert _me(client, b) == 200


def test_bad_or_expired_refresh_tokens_are_rejected(client):
    signup(client, "juan_rd")
    t = _login(client)
    for bad in ("basura", ".", "x.y", t["refresh_token"].split(".")[0] + ".otro"):
        assert _refresh(client, bad).status_code == 401
    t = _login(client)
    with _db() as db:
        db.execute(update(UserSession).values(expires_at=utcnow() - timedelta(minutes=1)))
        db.commit()
    assert _refresh(client, t["refresh_token"]).status_code == 401
    assert _me(client, t) == 401


def test_password_change_closes_the_other_sessions(client):
    signup(client, "juan_rd")
    here, other = _login(client), _login(client)
    body = {"current_password": PASSWORD, "new_password": "clave-nueva-22"}
    assert client.post(f"{API}/auth/password", headers=_h(here), json=body).status_code == 204
    assert _me(client, here) == 200
    assert _me(client, other) == 401
    assert _refresh(client, other["refresh_token"]).status_code == 401
    assert _refresh(client, here["refresh_token"]).status_code == 200
    _login(client, password="clave-nueva-22")
    bad = client.post(f"{API}/auth/token", data={"username": "juan_rd", "password": PASSWORD})
    assert bad.status_code == 401


def test_password_change_validations(client):
    signup(client, "juan_rd")
    t = _login(client)
    url = f"{API}/auth/password"
    wrong = {"current_password": "no-es-esta", "new_password": "clave-nueva-22"}
    same = {"current_password": PASSWORD, "new_password": PASSWORD}
    short = {"current_password": PASSWORD, "new_password": "corta"}
    assert client.post(url, headers=_h(t), json=wrong).status_code == 400
    assert client.post(url, headers=_h(t), json=same).status_code == 400
    assert client.post(url, headers=_h(t), json=short).status_code == 422
    assert client.post(url, json=wrong).status_code == 401
    assert _me(client, t) == 200
