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
