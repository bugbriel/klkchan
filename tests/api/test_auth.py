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
