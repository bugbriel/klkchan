"""Feed "Para ti": aprende del tiempo de lectura y permite borrar el historial."""
from app.core.embeddings import embed
from tests.helpers import API, make_post, signup


def _feed(client, headers):
    r = client.get(f"{API}/timelines/for-you", headers=headers)
    assert r.status_code == 200, r.text
    return [p["title"] for p in r.json()]


def test_similar_text_has_closer_vectors():
    def cos(a, b):
        return sum(v * b.get(k, 0) for k, v in a.items())

    base = embed([("béisbol dominicano y peloteros", 1)])
    assert cos(base, embed([("pelotero de beisbol", 1)])) > cos(base, embed([("precio del bitcoin", 1)]))


def test_reading_time_reorders_the_feed_and_can_be_forgotten(client):
    ana, beto = signup(client, "ana"), signup(client, "beto")
    liked = make_post(client, ana, "azua", "Pelota invernal: el Licey gana", body="béisbol")
    other = make_post(client, ana, "bahoruco", "Precio del bitcoin hoy", body="cripto mercado")
    make_post(client, ana, "azua", "Más pelota: las Águilas y el béisbol")
    make_post(client, ana, "bahoruco", "Guía de criptomonedas y bitcoin")

    reads = [{"post_id": liked["id"], "ms": 60000}, {"post_id": other["id"], "ms": 500}]
    assert client.post(f"{API}/reads", headers=beto, json={"reads": reads}).status_code == 204
    titles = _feed(client, beto)
    assert titles[0] == "Más pelota: las Águilas y el béisbol"

    assert client.delete(f"{API}/reads", headers=beto).status_code == 204
    assert _feed(client, beto)[0] == "Guía de criptomonedas y bitcoin"


def test_reads_need_a_session_and_sane_values(client):
    assert client.post(f"{API}/reads", json={"reads": [{"post_id": 1, "ms": 10}]}).status_code == 401
    assert client.get(f"{API}/timelines/for-you").status_code == 401
    beto = signup(client, "beto")
    assert client.post(f"{API}/reads", headers=beto, json={"reads": [{"post_id": 1, "ms": 10**9}]}).status_code == 422
    assert client.post(f"{API}/reads", headers=beto, json={"reads": [{"post_id": 999, "ms": 10}]}).status_code == 204
