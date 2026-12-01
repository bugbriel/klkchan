from tests.helpers import API, make_post, signup


def test_notifications_for_comments_and_replies(client):
    ana = signup(client, "ana")
    beto = signup(client, "beto")
    post = make_post(client, ana)
    base = f"{API}/posts/{post['id']}/comments"

    c = client.post(base, headers=beto, json={"body": "hola"}).json()
    client.post(base, headers=ana, json={"body": "gracias", "parent_id": c["id"]})
    client.post(base, headers=ana, json={"body": "yo mismo"})  # comentar lo propio no notifica

    ana_n = client.get(f"{API}/notifications", headers=ana).json()
    beto_n = client.get(f"{API}/notifications", headers=beto).json()
    assert [n["kind"] for n in ana_n] == ["comment"]
    assert [n["kind"] for n in beto_n] == ["reply"]
    assert client.get(f"{API}/notifications/unread-count", headers=ana).json() == {"count": 1}

    # nadie más puede marcarla como leída
    assert client.post(f"{API}/notifications/{ana_n[0]['id']}/read", headers=beto).status_code == 404
    client.post(f"{API}/notifications/read", headers=ana)
    assert client.get(f"{API}/notifications/unread-count", headers=ana).json() == {"count": 0}


def test_anonymous_comment_notification_does_not_leak_the_actor(client):
    ana = signup(client, "ana")
    beto = signup(client, "beto")
    post = make_post(client, ana, "confesiones")
    client.post(f"{API}/posts/{post['id']}/comments", headers=beto, json={"body": "x", "is_anonymous": True})
    n = client.get(f"{API}/notifications", headers=ana).json()[0]
    assert "beto" not in str(n)
