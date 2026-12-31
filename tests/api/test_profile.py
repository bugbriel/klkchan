from tests.helpers import API, make_post, signup

OWN = "/media/" + "a" * 32 + ".png"


def test_user_edits_own_profile(client):
    ana = signup(client, "ana_perfil")
    r = client.patch(f"{API}/users/me", headers=ana, json={"display_name": "  Ana RD ", "bio": "", "avatar_url": OWN})
    assert r.status_code == 200
    assert r.json()["display_name"] == "Ana RD"
    assert r.json()["bio"] is None
    assert client.get(f"{API}/users/ana_perfil").json()["avatar_url"] == OWN


def test_external_avatar_is_rejected(client):
    ana = signup(client, "ana_foto")
    r = client.patch(f"{API}/users/me", headers=ana, json={"avatar_url": "https://example.com/x.png"})
    assert r.status_code == 400


def test_deleted_comment_does_not_reveal_author(client):
    ana = signup(client, "ana_borra")
    post = make_post(client, ana, "rd-madrid", "Hola")
    pid = post["id"] if isinstance(post, dict) else post.json()["id"]
    c = client.post(f"{API}/posts/{pid}/comments", headers=ana, json={"body": "algo"}).json()
    assert client.delete(f"{API}/comments/{c['id']}", headers=ana).status_code in (200, 204)
    shown = client.get(f"{API}/posts/{pid}/comments").json()
    assert "ana_borra" not in str(shown)


def test_settings_only_change_the_session_owner(client):
    ana = signup(client, "ana_ajustes")
    signup(client, "beto_ajustes")
    beto_before = client.get(f"{API}/users/beto_ajustes").json()
    ana_me = client.get(f"{API}/users/me", headers=ana).json()

    # Los campos que señalan a otra cuenta no cambian de dueño ni tocan los datos de solo lectura.
    r = client.patch(f"{API}/users/me", headers=ana, json={
        "id": beto_before.get("id"), "username": "beto_ajustes", "email": "otra@example.com", "is_admin": True,
        "bio": "Soy Ana",
    })
    assert r.status_code in (200, 422)
    after = client.get(f"{API}/users/me", headers=ana).json()
    assert (after["username"], after["email"], after["is_admin"]) == (ana_me["username"], ana_me["email"], ana_me["is_admin"])
    assert client.get(f"{API}/users/beto_ajustes").json() == beto_before

    for method in ("patch", "put"):
        r = getattr(client, method)(f"{API}/users/beto_ajustes", headers=ana, json={"bio": "cambiada"})
        assert r.status_code in (404, 405)
    assert client.get(f"{API}/users/beto_ajustes").json() == beto_before


def test_settings_need_a_session(client):
    signup(client, "ana_sin_sesion")
    client.cookies.clear()
    assert client.patch(f"{API}/users/me", json={"bio": "x"}).status_code == 401
    assert client.patch(f"{API}/auth/change-password", json={"old_password": "x", "new_password": "Nueva-clave-123"}).status_code == 401
