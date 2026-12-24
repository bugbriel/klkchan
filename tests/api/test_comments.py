from tests.helpers import API, make_post, signup


def test_nested_comments_and_counts(client):
    a = signup(client, "ana")
    b = signup(client, "beto")
    post = make_post(client, a, "tecnologia-rd")
    base = f"{API}/posts/{post['id']}/comments"

    c1 = client.post(base, headers=b, json={"body": "raíz"}).json()
    c2 = client.post(base, headers=a, json={"body": "respuesta", "parent_id": c1["id"]}).json()
    tree = client.get(base).json()
    assert len(tree) == 1 and tree[0]["replies"][0]["id"] == c2["id"]
    assert client.get(f"{API}/posts/{post['id']}").json()["comment_count"] == 2


def test_reply_parent_must_belong_to_the_same_post(client):
    a = signup(client, "ana")
    p1 = make_post(client, a, title="Uno")
    p2 = make_post(client, a, title="Dos")
    c = client.post(f"{API}/posts/{p1['id']}/comments", headers=a, json={"body": "x"}).json()
    r = client.post(f"{API}/posts/{p2['id']}/comments", headers=a, json={"body": "y", "parent_id": c["id"]})
    assert r.status_code == 400


def test_only_author_can_delete_or_edit_a_comment(client):
    a = signup(client, "ana")
    b = signup(client, "beto")
    post = make_post(client, a)
    c = client.post(f"{API}/posts/{post['id']}/comments", headers=b, json={"body": "original"}).json()

    assert client.delete(f"{API}/comments/{c['id']}", headers=a).status_code == 403
    assert client.patch(f"{API}/comments/{c['id']}", headers=a, json={"body": "x"}).status_code == 403
    edited = client.patch(f"{API}/comments/{c['id']}", headers=b, json={"body": "corregido"}).json()
    assert edited["body"] == "corregido" and edited["edited"] is True

    assert client.delete(f"{API}/comments/{c['id']}", headers=b).status_code == 204
    assert client.get(f"{API}/posts/{post['id']}/comments").json() == []  # sin respuestas, desaparece
    assert client.patch(f"{API}/comments/{c['id']}", headers=b, json={"body": "zombi"}).status_code == 400


def test_comment_votes(client):
    a = signup(client, "ana")
    post = make_post(client, a)
    c = client.post(f"{API}/posts/{post['id']}/comments", headers=a, json={"body": "hola"}).json()
    r = client.put(f"{API}/comments/{c['id']}/vote", headers=a, json={"value": 1})
    assert r.json() == {"score": 1, "my_vote": 1}


def test_anonymous_comment_hides_author(client):
    h = signup(client, "secreto")
    post = make_post(client, h, "confesiones", is_anonymous=True)
    c = client.post(
        f"{API}/posts/{post['id']}/comments", headers=h, json={"body": "yo", "is_anonymous": True}
    )
    assert "secreto" not in c.text
