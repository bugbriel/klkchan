from tests.helpers import API, make_post, signup


def _comment(client, headers, post, body, parent=None):
    r = client.post(f"{API}/posts/{post['id']}/comments", headers=headers, json={"body": body, "parent_id": parent})
    assert r.status_code == 201, r.text
    return r.json()


def _state(client, post):
    tree = client.get(f"{API}/posts/{post['id']}/comments").json()
    return client.get(f"{API}/posts/{post['id']}").json()["comment_count"], tree


def test_deleted_comment_disappears_and_is_not_counted(client):
    ana = signup(client, "ana_borra")
    post = make_post(client, ana)
    root = _comment(client, ana, post, "raíz")
    leaf = _comment(client, ana, post, "respuesta", root["id"])

    assert client.delete(f"{API}/comments/{leaf['id']}", headers=ana).status_code == 204
    assert client.delete(f"{API}/comments/{leaf['id']}", headers=ana).status_code == 204  # repetir no descuenta
    count, tree = _state(client, post)
    assert count == 1 and [c["body"] for c in tree] == ["raíz"] and tree[0]["replies"] == []


def test_deleted_comment_with_replies_keeps_the_thread_until_they_go(client):
    ana = signup(client, "ana_hilo")
    post = make_post(client, ana)
    root = _comment(client, ana, post, "raíz")
    middle = _comment(client, ana, post, "medio", root["id"])
    last = _comment(client, ana, post, "final", middle["id"])

    client.delete(f"{API}/comments/{root['id']}", headers=ana)
    client.delete(f"{API}/comments/{middle['id']}", headers=ana)
    count, tree = _state(client, post)
    assert count == 1 and tree[0]["body"] == "[eliminado]"
    assert tree[0]["replies"][0]["replies"][0]["body"] == "final"

    client.delete(f"{API}/comments/{last['id']}", headers=ana)
    assert _state(client, post) == (0, [])
