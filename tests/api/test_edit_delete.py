"""Editar y eliminar: permisos que ve cada persona y bloqueos."""
from tests.helpers import API, make_post, signup


def _get(client, path, headers=None):
    r = client.get(f"{API}{path}", headers=headers or {})
    assert r.status_code == 200, r.text
    return r.json()


def test_only_the_author_gets_edit_and_delete(client):
    ana, beto = signup(client, "ana"), signup(client, "beto")
    post = make_post(client, ana, "azua", "Mi publicación")
    c = client.post(f"{API}/posts/{post['id']}/comments", headers=beto, json={"body": "hola"}).json()
    assert (c["is_mine"], c["can_delete"]) == (True, True)

    assert _get(client, f"/posts/{post['id']}", ana)["is_mine"] is True
    other = _get(client, f"/posts/{post['id']}", beto)
    assert (other["is_mine"], other["can_delete"]) == (False, False)
    assert _get(client, f"/posts/{post['id']}")["can_delete"] is False

    r = client.patch(f"{API}/comments/{c['id']}", headers=beto, json={"body": "cambiado"})
    assert r.json()["edited"] is True
    assert client.patch(f"{API}/comments/{c['id']}", headers=beto, json={"body": "   "}).status_code == 422
    # Con una respuesta, el eliminado sigue en el hilo (sin permisos); sin ella desaparecería.
    client.post(f"{API}/posts/{post['id']}/comments", headers=ana, json={"body": "respuesta", "parent_id": c["id"]})
    assert client.delete(f"{API}/comments/{c['id']}", headers=beto).status_code == 204
    gone = _get(client, f"/posts/{post['id']}/comments", beto)[0]
    assert (gone["deleted"], gone["is_mine"], gone["can_delete"]) == (True, False, False)

    assert client.delete(f"{API}/posts/{post['id']}", headers=ana).status_code == 204
    after = _get(client, f"/posts/{post['id']}", ana)
    assert (after["deleted"], after["is_mine"], after["can_delete"]) == (True, False, False)


def test_titles_are_stored_without_extra_spaces(client):
    ana = signup(client, "ana_titulo")
    post = make_post(client, ana, title="  Elecciones   Argentina  2027 ")
    assert post["title"] == "Elecciones Argentina 2027"
