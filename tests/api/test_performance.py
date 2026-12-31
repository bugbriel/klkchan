"""El número de consultas no debe crecer con lo que hay en pantalla, y los comentarios van por páginas."""
from sqlalchemy import event
from sqlalchemy.engine import Engine

from tests.helpers import API, make_post, signup


def count(client, path, headers):
    seen = []
    listener = lambda *args: seen.append(1)
    event.listen(Engine, "before_cursor_execute", listener)
    try:
        assert client.get(f"{API}{path}", headers=headers).status_code == 200
    finally:
        event.remove(Engine, "before_cursor_execute", listener)
    return len(seen)


def comment(client, post, headers, body, parent=None):
    r = client.post(f"{API}/posts/{post}/comments", headers=headers, json={"body": body, "parent_id": parent})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def test_feed_and_comments_cost_the_same_with_more_content(client):
    people = [signup(client, f"persona{i}") for i in range(4)]
    post = make_post(client, people[0])["id"]
    comment(client, post, people[1], "uno")
    feed, thread = count(client, "/timelines/public?sort=new", people[0]), count(client, f"/posts/{post}/comments", people[0])
    for i in range(8):
        make_post(client, people[i % 4])
        comment(client, post, people[i % 4], f"comentario {i}")
    assert count(client, "/timelines/public?sort=new", people[0]) == feed <= 12
    assert count(client, f"/posts/{post}/comments", people[0]) == thread <= 12


def test_comments_are_paged_by_thread(client):
    a = signup(client, "ana")
    post = make_post(client, a)["id"]
    roots = [comment(client, post, a, f"hilo {i}") for i in range(5)]
    reply = comment(client, post, a, "respuesta al último", parent=roots[4])

    def ids(query):
        return [c["id"] for c in client.get(f"{API}/posts/{post}/comments?{query}").json()]

    assert ids("limit=2") == roots[:2]
    assert ids("limit=2&offset=2") == roots[2:4]
    assert ids("limit=2&sort=new") == [roots[4], roots[3]]
    # El hilo de un enlace se incluye aunque no toque en esa página, con sus respuestas.
    assert ids(f"limit=2&focus={reply}") == roots[:2] + [roots[4]]
    last = client.get(f"{API}/posts/{post}/comments?limit=2&focus={reply}").json()[-1]
    assert [r["id"] for r in last["replies"]] == [reply]
    assert client.get(f"{API}/posts/{post}/comments?limit=0").status_code == 422


def test_long_threads_send_the_first_replies_and_the_rest_on_demand(client):
    a = signup(client, "ana")
    post = make_post(client, a)["id"]
    root = comment(client, post, a, "hilo")
    parent, replies = root, []
    for i in range(20):  # el límite de 30 comentarios por minuto es por persona
        parent = comment(client, post, a, f"respuesta {i}", parent=parent if i % 2 else root)
        replies.append(parent)
    b = signup(client, "beto")
    replies += [comment(client, post, b, f"otra {i}", parent=root) for i in range(15)]

    def thread(query=""):
        [top] = client.get(f"{API}/posts/{post}/comments?{query}").json()
        found, pending = [], list(top["replies"])
        while pending:
            node = pending.pop()
            found.append(node["id"])
            pending += node["replies"]
        return sorted(found), top["hidden_replies"]

    assert thread() == (replies[:30], 5)
    assert thread(f"full={root}") == (replies, 0)
    # Una respuesta enlazada se trae aunque quede después del corte.
    assert thread(f"focus={replies[-1]}") == (replies[:30] + [replies[-1]], 4)

