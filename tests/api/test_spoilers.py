from tests.api.test_admin import make_admin
from tests.helpers import API, make_post, signup


def test_post_can_be_marked_as_spoiler_and_unmarked(client):
    ana = signup(client, "ana_spoiler")
    created = client.post(f"{API}/communities/noticias/posts", headers=ana,
                          json={"title": "Final de la peli", "body": "texto", "is_spoiler": True})
    assert created.status_code == 201 and created.json()["is_spoiler"] is True
    edited = client.patch(f"{API}/posts/{created.json()['id']}", headers=ana, json={"is_spoiler": False})
    assert edited.json()["is_spoiler"] is False
    assert make_post(client, ana)["is_spoiler"] is False


def test_hidden_text_does_not_leak_into_tags_or_notifications(client):
    ana = signup(client, "ana_oculta")
    beto = signup(client, "beto_oculta")
    post = make_post(client, ana, body="Vean #cine ||muere #thanos|| >!y #loki!<")
    assert post["tags"] == ["cine"]
    client.post(f"{API}/posts/{post['id']}/comments", headers=beto, json={"body": "al final (2\\*3) ||gana el villano||"})
    notice = client.get(f"{API}/notifications", headers=ana).json()[0]
    assert notice["excerpt"] == "al final (2*3) [spoiler]"


def test_author_or_moderator_can_add_the_tag_later_and_it_is_not_an_edit(client):
    boss, ana, otro = signup(client, "jefa_tag"), signup(client, "ana_tag"), signup(client, "otro_tag")
    make_admin("jefa_tag")
    url = f"{API}/posts/{make_post(client, ana)['id']}/spoiler"

    assert client.put(url, headers=otro).status_code == 403
    marked = client.put(url, headers=ana)
    assert marked.status_code == 200 and marked.json()["is_spoiler"] is True and marked.json()["edited"] is False
    assert client.delete(url, headers=boss).json()["is_spoiler"] is False
    actions = [row["action"] for row in client.get(f"{API}/admin/audit", headers=boss).json()]
    assert "post.unspoiler" in actions and "post.spoiler" not in actions  # lo propio no se registra


def test_a_comment_image_can_be_a_spoiler_and_text_alone_cannot(client):
    ana = signup(client, "ana_img")
    post = make_post(client, ana)
    png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    url = client.post(f"{API}/uploads", headers=ana, files={"file": ("a.png", png, "image/png")}).json()["url"]
    comments = f"{API}/posts/{post['id']}/comments"

    tapada = client.post(comments, headers=ana, json={"image_url": url, "image_spoiler": True})
    assert tapada.status_code == 201 and tapada.json()["image_spoiler"] is True
    solo_texto = client.post(comments, headers=ana, json={"body": "nada", "image_spoiler": True})
    assert solo_texto.json()["image_spoiler"] is False
