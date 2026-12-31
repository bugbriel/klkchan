"""Eliminar la propia cuenta."""
from contextlib import contextmanager

from app.api.deps import get_db
from app.main import app
from app.models import User
from tests.helpers import API, make_post, signup

PASSWORD = "clave-segura-1"


@contextmanager
def database():
    """La base de la prueba, no la de desarrollo."""
    generator = app.dependency_overrides[get_db]()
    try:
        yield next(generator)
    finally:
        generator.close()


def test_deleting_the_account_removes_personal_data_and_keeps_posts(client):
    ana, beto = signup(client, "ana"), signup(client, "beto")
    post = make_post(client, ana)["id"]
    client.post(f"{API}/posts/{post}/comments", headers=ana, json={"body": "de ana"})
    client.post(f"{API}/chat/beto", headers=ana, json={"body": "hola"})
    client.post(f"{API}/chat/ana", headers=beto, json={"body": "qué tal"})
    password = client.get(f"{API}/users/me", headers=ana)
    assert password.status_code == 200

    def delete(**body):
        return client.post(f"{API}/users/me/delete", headers=ana, json=body)

    assert delete(username="otro", password="x").status_code == 400
    assert delete(username="ana", password="mala-clave").status_code == 400
    assert client.get(f"{API}/users/ana").status_code == 200

    assert delete(username="ana", password=PASSWORD).status_code == 204
    assert client.get(f"{API}/users/me", headers=ana).status_code == 401
    assert client.get(f"{API}/users/ana").status_code == 404

    author = client.get(f"{API}/posts/{post}").json()["author"]
    assert author["removed"] and author["anonymous"]
    [comment] = client.get(f"{API}/posts/{post}/comments").json()
    assert comment["body"] == "de ana" and comment["author"]["removed"]
    thread = client.get(f"{API}/chat/{author['username']}", headers=beto).json()
    assert [m["body"] for m in thread["messages"]] == ["qué tal"]
    assert client.post(f"{API}/chat/{author['username']}", headers=beto, json={"body": "?"}).status_code == 403

    with database() as db:
        row = db.query(User).filter(User.username == author["username"]).one()
        assert "ana" not in row.email and row.display_name == "Usuario eliminado" and row.deleted_at
    # Ni entrar con lo de antes, ni que otro tome el nombre; el correo sí queda libre.
    assert client.post(f"{API}/auth/token", data={"username": "ana", "password": PASSWORD}).status_code == 401
    taken = client.post(f"{API}/auth/register", json={"username": "Ana", "email": "nueva@example.com", "password": PASSWORD})
    assert taken.status_code == 409
    again = client.post(f"{API}/auth/register", json={"username": "ana_dos", "email": "ana@example.com", "password": PASSWORD})
    assert again.status_code == 201, again.text


def test_an_administrator_cannot_delete_the_account_while_admin(client):
    jefe = signup(client, "jefe")
    with database() as db:
        db.query(User).filter(User.username == "jefe").one().is_admin = True
        db.commit()
    r = client.post(f"{API}/users/me/delete", headers=jefe, json={"username": "jefe", "password": PASSWORD})
    assert r.status_code == 400
