import pytest

from app import ratelimit
from app.config import settings

from .conftest import signup

API = "/api/v1"


def _post(client, h, slug="noticias", title="Titular", body="", **extra):
    r = client.post(f"{API}/communities/{slug}/posts", headers=h, json={"title": title, "body": body, **extra})
    assert r.status_code == 201, r.text
    return r.json()


# ---------- edición ----------
def test_edit_post_and_comment_only_by_author(client):
    ana = signup(client, "ana")
    beto = signup(client, "beto")
    post = _post(client, ana, title="Titulo viejo", body="texto #viejo")
    assert post["edited"] is False

    # otro usuario no puede editar
    assert client.patch(f"{API}/posts/{post['id']}", headers=beto, json={"title": "Hackeado"}).status_code == 403
    assert client.patch(f"{API}/posts/{post['id']}", json={"title": "Anon"}).status_code == 401
    assert client.patch(f"{API}/posts/{post['id']}", headers=ana, json={}).status_code == 400

    r = client.patch(f"{API}/posts/{post['id']}", headers=ana, json={"title": "Titulo nuevo", "body": "ahora #nuevo"})
    assert r.status_code == 200
    out = r.json()
    assert out["title"] == "Titulo nuevo" and out["edited"] is True
    assert out["tags"] == ["nuevo"]  # las etiquetas se recalculan

    c = client.post(f"{API}/posts/{post['id']}/comments", headers=beto, json={"body": "original"}).json()
    assert client.patch(f"{API}/comments/{c['id']}", headers=ana, json={"body": "x"}).status_code == 403
    e = client.patch(f"{API}/comments/{c['id']}", headers=beto, json={"body": "corregido"}).json()
    assert e["body"] == "corregido" and e["edited"] is True

    # no se edita lo eliminado
    client.delete(f"{API}/comments/{c['id']}", headers=beto)
    assert client.patch(f"{API}/comments/{c['id']}", headers=beto, json={"body": "zombi"}).status_code == 400


def test_editing_keeps_anonymity(client):
    h = signup(client, "secreto")
    post = _post(client, h, slug="confesiones", title="Confesión", is_anonymous=True)
    out = client.patch(f"{API}/posts/{post['id']}", headers=h, json={"body": "más texto"}).json()
    assert out["author"]["anonymous"] is True and "secreto" not in str(out)


# ---------- búsqueda ----------
def test_search_posts_communities_users(client):
    h = signup(client, "buscador_rd")
    _post(client, h, title="Precio del arroz en el colmado")
    _post(client, h, slug="economia-rd", title="Salarios y arroz", body="el ARROZ sube")
    _post(client, h, title="Otra cosa distinta")

    found = client.get(f"{API}/search/posts?q=arroz").json()
    assert len(found) == 2  # insensible a mayúsculas, título o cuerpo
    only = client.get(f"{API}/search/posts?q=arroz&community=economia-rd").json()
    assert len(only) == 1 and only[0]["community"] == "economia-rd"

    assert any(c["slug"] == "politica-rd" for c in client.get(f"{API}/search/communities?q=politica").json())
    users = client.get(f"{API}/search/users?q=buscador").json()
    assert [u["username"] for u in users] == ["buscador_rd"]
    assert "email" not in str(users)


def test_search_treats_wildcards_literally_and_validates_length(client):
    h = signup(client, "comodin")
    _post(client, h, title="Descuento del 50% hoy")
    _post(client, h, title="Otra publicación")
    assert len(client.get(f"{API}/search/posts?q=50%25").json()) == 1  # "50%" literal
    assert client.get(f"{API}/search/posts?q=%25%25").json() == []  # "%%" no coincide con todo
    assert client.get(f"{API}/search/posts?q=a").status_code == 422


def test_search_hides_deleted_posts(client):
    h = signup(client, "borrador")
    p = _post(client, h, title="Contenido borrable único")
    client.delete(f"{API}/posts/{p['id']}", headers=h)
    assert client.get(f"{API}/search/posts?q=borrable").json() == []


# ---------- límites de tasa y cabeceras ----------
@pytest.fixture()
def limited(monkeypatch):
    monkeypatch.setattr(settings, "rate_limit_enabled", True)
    ratelimit.reset()


def test_login_rate_limit(client, limited):
    signup_ok = client.post(
        f"{API}/auth/register", json={"username": "limitado", "email": "l@example.com", "password": "clave-segura-1"}
    )
    assert signup_ok.status_code == 201
    codes = [
        client.post(f"{API}/auth/token", data={"username": "limitado", "password": "mala"}).status_code
        for _ in range(12)
    ]
    assert codes[:10] == [401] * 10
    assert codes[10] == 429
    r = client.post(f"{API}/auth/token", data={"username": "limitado", "password": "mala"})
    assert r.status_code == 429 and int(r.headers["Retry-After"]) >= 1


def test_register_rate_limit(client, limited):
    codes = [
        client.post(
            f"{API}/auth/register",
            json={"username": f"user{i}", "email": f"u{i}@example.com", "password": "clave-segura-1"},
        ).status_code
        for i in range(7)
    ]
    assert codes == [201] * 5 + [429] * 2


def test_post_rate_limit_is_per_user(client, limited):
    a = signup(client, "spammer")
    b = signup(client, "normal")
    results = [
        client.post(f"{API}/communities/noticias/posts", headers=a, json={"title": f"Spam {i}"}).status_code
        for i in range(12)
    ]
    assert results[:10] == [201] * 10 and results[10:] == [429, 429]
    # otro usuario no se ve afectado
    assert client.post(f"{API}/communities/noticias/posts", headers=b, json={"title": "Normal"}).status_code == 201


def test_security_headers(client):
    r = client.get("/health")
    assert r.headers["X-Content-Type-Options"] == "nosniff"
    assert "Referrer-Policy" in r.headers
