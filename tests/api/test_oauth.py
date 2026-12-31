"""Entrada con Google y Facebook. El proveedor se simula: aquí se prueba lo nuestro."""
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest

from app.core.config import settings
from app.core.security import decode_token
from app.services import oauth
from tests.helpers import API, signup

CSRF = {"X-KLK-CSRF": "1"}


@pytest.fixture()
def google(monkeypatch):
    monkeypatch.setattr(settings, "google_client_id", "id")
    monkeypatch.setattr(settings, "google_client_secret", "secret")
    who = {"identity": oauth.Identity("g-1", "nueva@example.com", True)}

    def fake(provider, code, redirect_uri, verifier):
        if code == "bad":
            raise httpx.ConnectError("sin red")
        return who["identity"]

    monkeypatch.setattr(oauth, "fetch_identity", fake)
    return who


def go(client, provider="google", code="ok", query="", state=None):
    """Recorre ida y vuelta; devuelve a qué dirección de la web se llega."""
    start = client.get(f"{API}/auth/oauth/{provider}/start{query}", follow_redirects=False)
    assert start.status_code == 303
    target = urlsplit(start.headers["location"])
    if target.netloc == urlsplit(settings.frontend_url).netloc:
        return start.headers["location"].removeprefix(settings.frontend_url)
    sent = parse_qs(target.query)
    back = client.get(f"{API}/auth/oauth/{provider}/callback", follow_redirects=False,
                      params={"code": code, "state": state or sent["state"][0]})
    assert back.status_code == 303
    return back.headers["location"].removeprefix(settings.frontend_url)


def complete(client, **data):
    return client.post(f"{API}/auth/oauth/complete", json=data, headers=CSRF)


def me(client):
    token = client.post(f"{API}/auth/refresh", headers=CSRF).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_providers_without_keys_are_not_offered(client):
    assert client.get(f"{API}/auth/providers").json() == {"google": False, "facebook": False}
    assert client.get(f"{API}/auth/oauth/google/start", follow_redirects=False).status_code == 404


def test_google_new_user_chooses_a_username_and_then_logs_in_again(client, google):
    assert go(client) == "/register/complete"
    pending = client.get(f"{API}/auth/oauth/pending").json()
    assert (pending["email"], pending["email_locked"]) == ("nueva@example.com", True)
    # El correo verificado por Google no se puede cambiar desde el formulario.
    r = complete(client, username="nueva_klk", email="otra@example.com")
    assert r.status_code == 201, r.text
    profile = client.get(f"{API}/users/me", headers={"Authorization": f"Bearer {r.json()['access_token']}"}).json()
    assert (profile["username"], profile["email"], profile["has_password"]) == ("nueva_klk", "nueva@example.com", False)
    client.cookies.clear()
    assert go(client, query="?next=/post/5") == "/auth/done?next=/post/5"
    assert client.get(f"{API}/users/me", headers=me(client)).json()["username"] == "nueva_klk"
    # Sin contraseña no se entra con ninguna.
    assert client.post(f"{API}/auth/token", data={"username": "nueva_klk", "password": "!"}).status_code == 401


def test_an_existing_email_is_never_taken_over(client, google):
    signup(client, "ana")
    google["identity"] = oauth.Identity("g-2", "ANA@example.com", True)
    client.cookies.clear()
    assert go(client) == "/login?error=exists"
    assert client.get(f"{API}/auth/oauth/pending").status_code == 400


def test_an_account_connects_google_from_settings_and_can_disconnect_it(client, google):
    signup(client, "ana")
    client.post(f"{API}/auth/token", data={"username": "ana", "password": "clave-segura-1"})
    assert go(client, query="?link=true") == "/settings/account?linked=google"
    headers = me(client)
    assert client.get(f"{API}/users/me/identities", headers=headers).json() == ["google"]
    client.cookies.clear()
    assert go(client) == "/auth/done"
    assert client.delete(f"{API}/users/me/identities/google", headers=me(client)).status_code == 204


def test_one_google_account_cannot_belong_to_two_users(client, google):
    for name in ("ana", "beto"):
        signup(client, name)
    for name, expected in (("ana", "/settings/account?linked=google"), ("beto", "/settings/account?error=linked_other")):
        client.cookies.clear()
        client.post(f"{API}/auth/token", data={"username": name, "password": "clave-segura-1"})
        assert go(client, query="?link=true") == expected


def test_linking_needs_a_session(client, google):
    assert go(client, query="?link=true") == "/login?next=/settings/account"


def test_the_only_way_in_cannot_be_disconnected(client, google):
    go(client)
    token = complete(client, username="solo_google").json()["access_token"]
    r = client.delete(f"{API}/users/me/identities/google", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 400


def test_facebook_email_is_not_trusted_and_can_be_typed(client, monkeypatch):
    monkeypatch.setattr(settings, "facebook_app_id", "id")
    monkeypatch.setattr(settings, "facebook_app_secret", "secret")
    monkeypatch.setattr(oauth, "fetch_identity", lambda *a: oauth.Identity("f-1", None, False))
    assert go(client, "facebook") == "/register/complete"
    assert client.get(f"{API}/auth/oauth/pending").json()["email_locked"] is False
    assert complete(client, username="sin_correo").status_code == 400
    assert complete(client, username="sin_correo", email="fb@example.com").status_code == 201


def test_forged_state_cancelled_and_provider_failures(client, google):
    assert go(client, state="inventado") == "/login?error=state"
    assert go(client, code="") == "/login?error=cancelled"
    assert go(client, code="bad") == "/login?error=provider"
    # Sin haber empezado aquí (cookie ausente) la vuelta no vale.
    client.cookies.clear()
    r = client.get(f"{API}/auth/oauth/google/callback?code=ok&state=x", follow_redirects=False)
    assert r.headers["location"].endswith("/login?error=state")


def test_signup_cookie_is_not_a_session_and_completing_needs_csrf(client, google):
    go(client)
    cookie = client.cookies.get("klk_signup")
    assert cookie and decode_token(cookie) is None
    assert client.get(f"{API}/users/me", headers={"Authorization": f"Bearer {cookie}"}).status_code == 401
    assert client.post(f"{API}/auth/oauth/complete", json={"username": "x_usuario"}).status_code == 403


def test_next_only_accepts_internal_destinations(client, google):
    go(client)
    complete(client, username="destinos")
    for bad in ("//evil.example", "https://evil.example", "/admin"):
        client.cookies.clear()
        assert go(client, query=f"?next={bad}") == "/auth/done"
