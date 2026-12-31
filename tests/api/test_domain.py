"""Con un dominio propio la web puede abrirse con varios nombres: iniciar sesión debe funcionar."""
from app.core.config import settings
from tests.helpers import API, signup

LOGIN = {"username": "ana", "password": "clave-segura-1"}


def login(client, **headers):
    return client.post(f"{API}/auth/token", data=LOGIN, headers=headers).status_code


def test_the_site_can_be_used_under_any_of_its_names(client):
    signup(client, "ana")
    for name in ("klkchan.com", "www.klkchan.com"):
        assert login(client, Host=name, Origin=f"https://{name}") == 200


def test_another_site_is_still_refused(client):
    signup(client, "ana")
    assert login(client, Host="klkchan.com", Origin="https://otra.example") == 403
    assert login(client, Host="klkchan.com", Origin="http://klkchan.com") == 403
    assert login(client, Host="klkchan.com", Origin="null") == 403


def test_the_forwarded_name_only_counts_behind_the_proxy(client, monkeypatch):
    signup(client, "ana")
    headers = {"Host": "interno", "X-Forwarded-Host": "klkchan.com", "Origin": "https://klkchan.com"}
    assert login(client, **headers) == 403
    monkeypatch.setattr(settings, "trust_proxy", True)
    assert login(client, **headers) == 200
