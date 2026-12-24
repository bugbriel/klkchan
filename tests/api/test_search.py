from tests.helpers import API, make_post, signup


def test_search_posts_communities_users(client):
    h = signup(client, "buscador_rd")
    make_post(client, h, title="Precio del arroz en el colmado")
    make_post(client, h, "economia-rd", "Salarios y arroz", "el ARROZ sube")
    make_post(client, h, title="Otra cosa distinta")

    assert len(client.get(f"{API}/search/posts?q=arroz").json()) == 2  # sin distinguir mayúsculas
    only = client.get(f"{API}/search/posts?q=arroz&community=economia-rd").json()
    assert len(only) == 1 and only[0]["community"] == "economia-rd"

    assert any(c["slug"] == "politica-rd" for c in client.get(f"{API}/search/communities?q=politica").json())
    users = client.get(f"{API}/search/users?q=buscador").json()
    assert [u["username"] for u in users] == ["buscador_rd"]
    assert "email" not in str(users)


def test_search_treats_wildcards_literally_and_validates_length(client):
    h = signup(client, "comodin")
    make_post(client, h, title="Descuento del 50% hoy")
    make_post(client, h, title="Otra publicación")
    assert len(client.get(f"{API}/search/posts?q=50%25").json()) == 1  # "50%" literal
    assert client.get(f"{API}/search/posts?q=%25%25").json() == []  # "%%" no coincide con todo
    assert client.get(f"{API}/search/posts?q=a").status_code == 422


def test_search_hides_deleted_posts(client):
    h = signup(client, "borrador")
    p = make_post(client, h, title="Contenido borrable único")
    client.delete(f"{API}/posts/{p['id']}", headers=h)
    assert client.get(f"{API}/search/posts?q=borrable").json() == []


def test_search_ignores_accents(client):
    h = signup(client, "tildes")
    make_post(client, h, title="La película de anoche")
    make_post(client, h, title="Musica nueva")

    slugs = [c["slug"] for c in client.get(f"{API}/communities", params={"q": "san jose"}).json()]
    assert slugs == ["san-jose-de-ocoa"]
    assert [p["title"] for p in client.get(f"{API}/search/posts", params={"q": "PELICULA"}).json()] == ["La película de anoche"]
    assert [p["title"] for p in client.get(f"{API}/search/posts", params={"q": "música"}).json()] == ["Musica nueva"]


def test_lists_show_the_current_score(client):
    h = signup(client, "votante")
    post = make_post(client, h, title="Con un voto")
    client.put(f"{API}/posts/{post['id']}/vote", headers=h, json={"value": 1})
    for url in ("/timelines/public", "/communities/noticias/posts", "/users/votante/posts"):
        assert client.get(f"{API}{url}").json()[0]["score"] == 1, url
