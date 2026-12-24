"""Publicaciones fijadas e imágenes en los comentarios."""
from app.core.config import settings
from tests.api.test_admin import make_admin
from tests.helpers import API, make_post, signup

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


def _titles(client, **params):
    return [p["title"] for p in client.get(f"{API}/communities/noticias/posts", params=params).json()]


def test_only_moderators_pin_and_pinned_posts_go_first_in_every_order(client):
    boss = signup(client, "jefa")
    user = signup(client, "maria")
    make_admin("jefa")
    posts = {t: make_post(client, user, title=t) for t in ("Primera", "Segunda", "Tercera", "Cuarta")}

    assert client.put(f"{API}/posts/{posts['Primera']['id']}/pin", headers=user).status_code == 403
    r = client.put(f"{API}/posts/{posts['Primera']['id']}/pin", headers=boss)
    assert r.status_code == 200 and r.json()["pinned"] is True and r.json()["can_pin"] is True
    for sort in ("new", "hot", "top"):
        assert _titles(client, sort=sort)[0] == "Primera", sort
    # Paginando no se repite ni se salta ninguna.
    pages = _titles(client, sort="new", limit=2) + _titles(client, sort="new", limit=2, offset=2)
    assert pages == ["Primera", "Cuarta", "Tercera", "Segunda"]

    client.put(f"{API}/posts/{posts['Segunda']['id']}/pin", headers=boss)
    third = client.put(f"{API}/posts/{posts['Tercera']['id']}/pin", headers=boss)
    assert third.status_code == 400 and "2" in third.json()["detail"]
    assert client.delete(f"{API}/posts/{posts['Segunda']['id']}/pin", headers=boss).json()["pinned"] is False
    assert client.get(f"{API}/admin/audit", headers=boss).json()[0]["action"] == "post.unpin"


def test_comments_can_carry_one_of_our_images(client, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    ana = signup(client, "ana_foto")
    beto = signup(client, "beto_foto")
    post = make_post(client, beto)
    url = client.post(f"{API}/uploads", headers=ana, files={"file": ("a.png", PNG, "image/png")}).json()["url"]
    comments = f"{API}/posts/{post['id']}/comments"

    assert client.post(comments, headers=ana, json={"body": "  "}).status_code == 422
    assert client.post(comments, headers=ana, json={"image_url": "https://rastreador.example/pixel.png"}).status_code == 400
    r = client.post(comments, headers=ana, json={"image_url": url})
    assert r.status_code == 201 and r.json()["image_url"] == url and r.json()["body"] == ""
    assert client.get(f"{API}/notifications", headers=beto).json()[0]["excerpt"] == "[imagen]"

    # Si su autor lo borra, la imagen se va con él.
    stored = tmp_path / url.removeprefix("/media/")
    assert stored.exists()
    assert client.delete(f"{API}/comments/{r.json()['id']}", headers=ana).status_code == 204
    assert not stored.exists()
