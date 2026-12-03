from tests.helpers import API, signup


def test_register_login_and_me(client):
    h = signup(client, "juan_rd")
    me = client.get(f"{API}/users/me", headers=h).json()
    assert me["username"] == "juan_rd"
    assert "password" not in me and "password_hash" not in me


def test_duplicate_username_is_rejected_case_insensitively(client):
    signup(client, "juan_rd")
    r = client.post(
        f"{API}/auth/register",
        json={"username": "JUAN_RD", "email": "otro@example.com", "password": "clave-segura-1"},
    )
    assert r.status_code == 409


def test_login_accepts_email_and_rejects_bad_password(client):
    signup(client, "juan_rd")
    ok = client.post(f"{API}/auth/token", data={"username": "juan_rd@example.com", "password": "clave-segura-1"})
    assert ok.status_code == 200
    bad = client.post(f"{API}/auth/token", data={"username": "juan_rd", "password": "x"})
    assert bad.status_code == 401


def test_protected_routes_require_a_token(client):
    assert client.get(f"{API}/users/me").status_code == 401
    assert client.get(f"{API}/users/me", headers={"Authorization": "Bearer basura"}).status_code == 401


def test_validation_rejects_bad_registration(client):
    r = client.post(
        f"{API}/auth/register",
        json={"username": "x", "email": "no-es-correo", "password": "corta"},
    )
    assert r.status_code == 422


def test_login_by_username_or_email_reaches_the_same_account(client):
    signup(client, "juan_rd")
    ids = []
    for identifier in ("JUAN_RD", "Juan_RD@Example.com"):
        r = client.post(f"{API}/auth/token", data={"username": identifier, "password": "clave-segura-1"})
        assert r.status_code == 200, r.text
        h = {"Authorization": f"Bearer {r.json()['access_token']}"}
        ids.append(client.get(f"{API}/users/me", headers=h).json()["id"])
    assert ids[0] == ids[1]


def test_rejected_duplicate_register_does_not_change_the_password(client):
    signup(client, "juan_rd")
    dup = client.post(
        f"{API}/auth/register",
        json={"username": "juan_rd", "email": "juan_rd@example.com", "password": "otra-clave-22"},
    )
    assert dup.status_code == 409
    login = lambda p: client.post(f"{API}/auth/token", data={"username": "juan_rd", "password": p})
    assert login("clave-segura-1").status_code == 200
    assert login("otra-clave-22").status_code == 401

