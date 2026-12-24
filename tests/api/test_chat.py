"""Chat privado: quién ve qué, leídos, bloqueos y frenos."""
from app.services import chat
from tests.helpers import API, signup

CSRF = {"X-KLK-CSRF": "1"}


def _send(client, headers, to, body="Klk, ¿cómo va todo?"):
    return client.post(f"{API}/chat/{to}", headers=headers, json={"body": body})


def _unread(client, headers):
    return client.get(f"{API}/chat/unread-count", headers=headers).json()["count"]


def test_two_people_talk_and_nobody_else_sees_it(client):
    ana, beto, carlos = signup(client, "ana_chat"), signup(client, "beto_chat"), signup(client, "carlos_chat")
    first = _send(client, ana, "BETO_chat", "  hola beto  ")
    assert first.status_code == 201, first.text
    assert first.json()["body"] == "hola beto" and first.json()["mine"] is True

    assert _unread(client, beto) == 1 and _unread(client, ana) == 0
    [conversation] = client.get(f"{API}/chat", headers=beto).json()
    assert conversation["user"]["username"] == "ana_chat" and conversation["unread"] == 1 and conversation["last"]["mine"] is False

    thread = client.get(f"{API}/chat/ana_chat", headers=beto).json()
    assert [m["body"] for m in thread["messages"]] == ["hola beto"] and thread["blocked"] is False
    assert _unread(client, beto) == 0  # abrirla la deja leída

    reply = _send(client, beto, "ana_chat", "dime a ver").json()
    newer = client.get(f"{API}/chat/beto_chat?after={first.json()['id']}", headers=ana).json()
    assert [m["id"] for m in newer["messages"]] == [reply["id"]]

    assert client.get(f"{API}/chat", headers=carlos).json() == []
    assert client.get(f"{API}/chat/ana_chat", headers=carlos).json()["messages"] == []


def test_it_needs_a_session_a_real_person_and_some_text(client):
    ana = signup(client, "ana_chat")
    assert client.get(f"{API}/chat").status_code == 401
    assert _send(client, ana, "ana_chat").status_code == 400  # a uno mismo
    assert _send(client, ana, "nadie_asi").status_code == 404
    signup(client, "beto_chat")
    assert _send(client, ana, "beto_chat", "   ").status_code == 400
    assert _send(client, ana, "beto_chat", "x" * 2001).status_code == 422


def test_blocking_stops_messages_and_hides_the_count(client):
    ana, beto = signup(client, "ana_chat"), signup(client, "beto_chat")
    _send(client, ana, "beto_chat")
    assert client.put(f"{API}/chat/ana_chat/block", headers={**beto, **CSRF}).status_code == 204
    assert _unread(client, beto) == 0
    refused = _send(client, ana, "beto_chat")
    assert refused.status_code == 403 and "bloque" not in refused.text.lower()  # no delata el bloqueo
    assert _send(client, beto, "ana_chat").status_code == 403  # ni al revés mientras dure
    assert client.get(f"{API}/chat/ana_chat", headers=beto).json()["blocked"] is True
    assert client.delete(f"{API}/chat/ana_chat/block", headers={**beto, **CSRF}).status_code == 204
    assert _send(client, ana, "beto_chat").status_code == 201


def test_there_is_a_daily_limit_of_new_people(client, monkeypatch):
    monkeypatch.setattr(chat, "NEW_PEOPLE_PER_DAY", 2)
    ana = signup(client, "ana_chat")
    for name in ("uno_chat", "dos_chat", "tres_chat"):
        signup(client, name)
    assert _send(client, ana, "uno_chat").status_code == 201
    assert _send(client, ana, "dos_chat").status_code == 201
    assert _send(client, ana, "tres_chat").status_code == 403
    assert _send(client, ana, "uno_chat").status_code == 201  # con quien ya hablaba, sin límite
