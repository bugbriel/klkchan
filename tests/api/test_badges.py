"""Insignias públicas: verificado y rol. Lo anónimo nunca las muestra."""
from tests.api.test_admin import make_admin
from tests.helpers import API, make_post, signup


def _uid(client, admin, username):
    return client.get(f"{API}/admin/users", headers=admin, params={"q": username}).json()[0]["id"]


def _comment(client, headers, post, **extra):
    r = client.post(f"{API}/posts/{post['id']}/comments", headers=headers, json={"body": "hola", **extra})
    assert r.status_code == 201, r.text
    return r.json()


def test_only_a_site_admin_can_verify_and_it_is_audited(client):
    boss = signup(client, "jefa")
    user = signup(client, "maria")
    make_admin("jefa")
    uid = _uid(client, boss, "maria")

    assert client.post(f"{API}/admin/users/{uid}/verify", headers=user, json={"verified": True}).status_code == 403
    # Nadie se verifica solo desde su perfil: el campo se ignora.
    client.patch(f"{API}/users/me", headers=user, json={"is_verified": True, "is_admin": True})
    profile = client.get(f"{API}/users/maria").json()
    assert profile["is_verified"] is False and profile["is_admin"] is False

    r = client.post(f"{API}/admin/users/{uid}/verify", headers=boss, json={"verified": True})
    assert r.status_code == 200 and r.json()["is_verified"] is True
    assert client.get(f"{API}/users/maria").json()["is_verified"] is True
    assert client.get(f"{API}/admin/audit", headers=boss).json()[0]["action"] == "user.verify"
    # Un admin sí puede verificarse a sí mismo.
    me = _uid(client, boss, "jefa")
    assert client.post(f"{API}/admin/users/{me}/verify", headers=boss, json={"verified": True}).status_code == 200


def test_authors_show_their_badges_but_anonymous_ones_never_do(client):
    boss = signup(client, "jefa")
    make_admin("jefa")
    client.post(f"{API}/admin/users/{_uid(client, boss, 'jefa')}/verify", headers=boss, json={"verified": True})

    post = make_post(client, boss)
    assert post["author"]["role"] == "admin" and post["author"]["is_verified"] is True
    assert _comment(client, boss, post)["author"]["role"] == "admin"
    assert client.get(f"{API}/users/jefa").json()["is_admin"] is True

    hidden = make_post(client, boss, slug="confesiones", is_anonymous=True)
    reply = _comment(client, boss, hidden, is_anonymous=True)
    for author in (hidden["author"], reply["author"]):
        assert author["anonymous"] is True
        assert author["role"] is None and author["is_verified"] is False


def test_community_moderators_are_marked_only_inside_their_community(client):
    boss = signup(client, "jefa")
    mod = signup(client, "moderador")
    make_admin("jefa")
    r = client.post(f"{API}/admin/communities/noticias/moderators", headers=boss, json={"username": "moderador"})
    assert r.status_code == 200, r.text

    assert make_post(client, mod, slug="noticias")["author"]["role"] == "mod"
    assert make_post(client, mod, slug="azua")["author"]["role"] is None


def test_profiles_say_who_moderates_a_community(client):
    founder = signup(client, "fundadora_mod")
    signup(client, "vecino_raso")
    r = client.post(f"{API}/communities", headers=founder, json={"slug": "mi-bloque", "name": "Mi bloque"})
    assert r.status_code == 201
    assert client.get(f"{API}/users/fundadora_mod").json()["is_moderator"] is True
    assert client.get(f"{API}/users/vecino_raso").json()["is_moderator"] is False
