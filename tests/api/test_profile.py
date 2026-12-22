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
