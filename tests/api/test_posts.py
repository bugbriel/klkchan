from tests.helpers import API, make_post, signup


def test_create_post_extracts_hashtags(client):
    a = signup(client, "ana")
    post = make_post(client, a, "tecnologia-rd", "Mi primer post", "Hola #klk y #Programación")
    assert set(post["tags"]) == {"klk", "programación"}


def test_voting_changes_and_removes_votes(client):
    a = signup(client, "ana")
    b = signup(client, "beto")
    post = make_post(client, a, "tecnologia-rd")
    url = f"{API}/posts/{post['id']}/vote"
    assert client.put(url, headers=b, json={"value": 1}).json()["score"] == 1
    assert client.put(url, headers=a, json={"value": 1}).json()["score"] == 2
    assert client.put(url, headers=b, json={"value": -1}).json()["score"] == 0
    assert client.put(url, headers=b, json={"value": 0}).json()["score"] == 1
    assert client.put(url, json={"value": 1}).status_code == 401


def test_link_and_image_posts_set_their_kind_and_reject_unsafe_urls(client):
    h = signup(client, "validador")
    link = make_post(client, h, title="Un enlace", url="https://example.com/nota")
    assert link["kind"] == "link"
    bad = client.post(
        f"{API}/communities/noticias/posts", headers=h, json={"title": "Enlace malo", "url": "javascript:alert(1)"}
    )
    assert bad.status_code == 422


def test_anonymous_posts_hide_the_author_everywhere(client):
    h = signup(client, "secreto")
    r = client.post(
        f"{API}/communities/confesiones/posts",
        headers=h,
        json={"title": "Una confesión", "body": "texto", "is_anonymous": True},
    )
    post = r.json()
    assert post["author"]["anonymous"] is True and post["author"]["username"].startswith("Anon-")
    assert "secreto" not in r.text
    assert client.get(f"{API}/users/secreto/posts").json() == []
    assert client.get(f"{API}/users/secreto").json()["post_count"] == 0


def test_only_the_author_can_edit_a_post(client):
    ana = signup(client, "ana")
    beto = signup(client, "beto")
    post = make_post(client, ana, title="Titulo viejo", body="texto #viejo")
    assert post["edited"] is False

    url = f"{API}/posts/{post['id']}"
    assert client.patch(url, headers=beto, json={"title": "Hackeado"}).status_code == 403
    assert client.patch(url, json={"title": "Anon"}).status_code == 401
    assert client.patch(url, headers=ana, json={}).status_code == 400

    out = client.patch(url, headers=ana, json={"title": "Titulo nuevo", "body": "ahora #nuevo"}).json()
    assert out["title"] == "Titulo nuevo" and out["edited"] is True
    assert out["tags"] == ["nuevo"]  # las etiquetas se recalculan


def test_editing_an_anonymous_post_keeps_anonymity(client):
    h = signup(client, "secreto")
    post = make_post(client, h, "confesiones", "Confesión", is_anonymous=True)
    out = client.patch(f"{API}/posts/{post['id']}", headers=h, json={"body": "más texto"}).json()
    assert out["author"]["anonymous"] is True and "secreto" not in str(out)


def test_delete_post_by_author_marks_it_deleted(client):
    h = signup(client, "borrador")
    post = make_post(client, h, title="Para borrar")
    assert client.delete(f"{API}/posts/{post['id']}", headers=h).status_code == 204
    assert client.get(f"{API}/posts/{post['id']}").json()["title"] == "[eliminado]"
    other = signup(client, "intruso")
    again = make_post(client, h, title="Otra")
    assert client.delete(f"{API}/posts/{again['id']}", headers=other).status_code == 403
