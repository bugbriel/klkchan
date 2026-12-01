from .conftest import signup

API = "/api/v1"


def test_seed_communities(client):
    rows = client.get(f"{API}/communities?limit=100").json()
    slugs = {c["slug"] for c in rows}
    assert {"politica-rd", "el-desahogo", "santiago", "distrito-nacional"} <= slugs
    provincias = client.get(f"{API}/communities?kind=provincia&limit=100").json()
    assert len(provincias) == 32  # 31 provincias + Distrito Nacional


def test_auth_flow(client):
    h = signup(client, "juan_rd")
    me = client.get(f"{API}/users/me", headers=h).json()
    assert me["username"] == "juan_rd"
    assert "password" not in me and "password_hash" not in me
    # duplicado
    r = client.post(
        f"{API}/auth/register",
        json={"username": "JUAN_RD", "email": "otro@example.com", "password": "clave-segura-1"},
    )
    assert r.status_code == 409
    # clave incorrecta y sin token
    assert client.post(f"{API}/auth/token", data={"username": "juan_rd", "password": "x"}).status_code == 401
    assert client.get(f"{API}/users/me").status_code == 401


def test_post_comment_vote_flow(client):
    a = signup(client, "ana")
    b = signup(client, "beto")

    r = client.post(
        f"{API}/communities/tecnologia-rd/posts",
        headers=a,
        json={"title": "Mi primer post", "body": "Hola #klk y #Programación"},
    )
    assert r.status_code == 201, r.text
    post = r.json()
    assert set(post["tags"]) == {"klk", "programación"}

    # votos: cambiar y quitar
    assert client.put(f"{API}/posts/{post['id']}/vote", headers=b, json={"value": 1}).json()["score"] == 1
    assert client.put(f"{API}/posts/{post['id']}/vote", headers=a, json={"value": 1}).json()["score"] == 2
    assert client.put(f"{API}/posts/{post['id']}/vote", headers=b, json={"value": -1}).json()["score"] == 0
    assert client.put(f"{API}/posts/{post['id']}/vote", headers=b, json={"value": 0}).json()["score"] == 1
    assert client.put(f"{API}/posts/{post['id']}/vote", json={"value": 1}).status_code == 401

    # comentarios anidados
    c1 = client.post(f"{API}/posts/{post['id']}/comments", headers=b, json={"body": "raíz"}).json()
    c2 = client.post(
        f"{API}/posts/{post['id']}/comments", headers=a, json={"body": "respuesta", "parent_id": c1["id"]}
    ).json()
    tree = client.get(f"{API}/posts/{post['id']}/comments").json()
    assert len(tree) == 1 and tree[0]["replies"][0]["id"] == c2["id"]
    assert client.get(f"{API}/posts/{post['id']}").json()["comment_count"] == 2

    # solo el autor (o moderador) puede borrar
    assert client.delete(f"{API}/comments/{c1['id']}", headers=a).status_code == 403
    assert client.delete(f"{API}/comments/{c1['id']}", headers=b).status_code == 204
    assert client.get(f"{API}/posts/{post['id']}/comments").json()[0]["body"] == "[eliminado]"


def test_anonymous_posts_hide_author(client):
    h = signup(client, "secreto")
    r = client.post(
        f"{API}/communities/confesiones/posts",
        headers=h,
        json={"title": "Una confesión", "body": "texto", "is_anonymous": True},
    )
    post = r.json()
    assert post["author"]["anonymous"] is True
    assert post["author"]["username"].startswith("Anon-")
    assert "secreto" not in r.text

    # no aparece en el perfil ni cuenta para estadísticas públicas
    assert client.get(f"{API}/users/secreto/posts").json() == []
    assert client.get(f"{API}/users/secreto").json()["post_count"] == 0

    # tampoco en comentarios anónimos
    c = client.post(
        f"{API}/posts/{post['id']}/comments", headers=h, json={"body": "yo", "is_anonymous": True}
    )
    assert "secreto" not in c.text


def test_anonymity_can_be_disabled_per_community(client):
    h = signup(client, "usuario")
    client.post(
        f"{API}/communities",
        headers=h,
        json={"slug": "sin-anonimos", "name": "Sin anónimos", "allow_anonymous": False},
    )
    r = client.post(
        f"{API}/communities/sin-anonimos/posts",
        headers=h,
        json={"title": "Prueba", "is_anonymous": True},
    )
    assert r.status_code == 400


def test_membership_and_home_timeline(client):
    h = signup(client, "maria")
    other = signup(client, "pedro")
    client.post(f"{API}/communities/el-coro/posts", headers=other, json={"title": "Meme del día"})
    client.post(f"{API}/communities/deportes-rd/posts", headers=other, json={"title": "Pelota!"})

    assert client.get(f"{API}/timelines/home", headers=h).json() == []
    assert client.post(f"{API}/communities/el-coro/join", headers=h).status_code == 204
    home = client.get(f"{API}/timelines/home", headers=h).json()
    assert [p["community"] for p in home] == ["el-coro"]
    assert client.get(f"{API}/communities/el-coro", headers=h).json()["is_member"] is True
    client.delete(f"{API}/communities/el-coro/join", headers=h)
    assert client.get(f"{API}/timelines/home", headers=h).json() == []


def test_trends_and_tag_timeline(client):
    h = signup(client, "tendencia")
    for i in range(3):
        client.post(f"{API}/communities/noticias/posts", headers=h, json={"title": f"Noticia {i} #apagon"})
    client.post(f"{API}/communities/el-coro/posts", headers=h, json={"title": "Meme #risa"})

    tags = client.get(f"{API}/trends/tags").json()
    assert tags[0] == {"name": "apagon", "posts": 3}
    comms = client.get(f"{API}/trends/communities").json()
    assert comms[0]["slug"] == "noticias"
    assert len(client.get(f"{API}/tags/apagon/posts").json()) == 3
    assert len(client.get(f"{API}/trends/posts").json()) == 4


def test_new_pagination_with_max_id(client):
    h = signup(client, "paginador")
    ids = [
        client.post(f"{API}/communities/noticias/posts", headers=h, json={"title": f"Post {i}"}).json()["id"]
        for i in range(5)
    ]
    page1 = client.get(f"{API}/communities/noticias/posts?sort=new&limit=2").json()
    assert [p["id"] for p in page1] == [ids[4], ids[3]]
    page2 = client.get(f"{API}/communities/noticias/posts?sort=new&limit=2&max_id={page1[-1]['id']}").json()
    assert [p["id"] for p in page2] == [ids[2], ids[1]]


def test_validation_rejects_bad_input(client):
    h = signup(client, "validador")
    r = client.post(
        f"{API}/communities/noticias/posts",
        headers=h,
        json={"title": "Enlace malo", "url": "javascript:alert(1)"},
    )
    assert r.status_code == 422
    assert client.post(
        f"{API}/auth/register",
        json={"username": "x", "email": "no-es-correo", "password": "corta"},
    ).status_code == 422
