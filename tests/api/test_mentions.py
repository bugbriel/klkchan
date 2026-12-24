"""Escribir @usuario en una publicación o comentario le avisa."""
from tests.helpers import API, make_post, signup


def _kinds(client, headers):
    return [n["kind"] for n in client.get(f"{API}/notifications", headers=headers).json()]


def _comment(client, headers, post, body, parent=None):
    r = client.post(f"{API}/posts/{post['id']}/comments", headers=headers, json={"body": body, "parent_id": parent})
    assert r.status_code == 201, r.text
    return r.json()


def test_mentions_in_posts_and_comments_notify(client):
    ana = signup(client, "ana_menciona")
    beto = signup(client, "Beto_Perez")
    carla = signup(client, "carla")

    # Sin importar mayúsculas, y con el guion bajo escapado por el editor.
    post = make_post(client, ana, body="Mira esto @beto\\_perez, y tú también (@Carla).")
    assert _kinds(client, beto) == ["mention"] and _kinds(client, carla) == ["mention"]

    _comment(client, ana, post, "@carla responde")
    assert _kinds(client, carla) == ["mention", "mention"]


def test_mentions_ignore_self_code_emails_and_do_not_duplicate(client):
    ana = signup(client, "ana_menciona")
    beto = signup(client, "beto")

    make_post(client, ana, body="yo soy @ana_menciona; escribe a x@beto.com, `@beto`, https://m.com/@beto")
    assert _kinds(client, ana) == [] and _kinds(client, beto) == []

    post = make_post(client, ana, body="nada")
    root = _comment(client, beto, post, "hola")
    _comment(client, ana, post, "@beto mira", root["id"])
    assert _kinds(client, beto) == ["reply"]  # un solo aviso, no dos


def test_one_message_cannot_notify_more_than_five_people(client):
    ana = signup(client, "ana_menciona")
    people = [signup(client, f"persona{i}") for i in range(7)]
    make_post(client, ana, body=" ".join(f"@persona{i}" for i in range(7)))
    assert sum(len(_kinds(client, h)) for h in people) == 5
