from tests.helpers import API, make_post, signup


def test_trends_and_tag_timeline(client):
    h = signup(client, "tendencia")
    for i in range(3):
        make_post(client, h, "noticias", f"Noticia {i} #apagon")
    make_post(client, h, "el-coro", "Meme #risa")

    tags = client.get(f"{API}/trends/tags").json()
    assert tags[0] == {"name": "apagon", "posts": 3}
    assert client.get(f"{API}/trends/communities").json()[0]["slug"] == "noticias"
    assert len(client.get(f"{API}/tags/apagon/posts").json()) == 3
    assert len(client.get(f"{API}/trends/posts").json()) == 4


def test_new_pagination_with_max_id(client):
    h = signup(client, "paginador")
    ids = [make_post(client, h, "noticias", f"Post {i}")["id"] for i in range(5)]
    page1 = client.get(f"{API}/communities/noticias/posts?sort=new&limit=2").json()
    assert [p["id"] for p in page1] == [ids[4], ids[3]]
    page2 = client.get(f"{API}/communities/noticias/posts?sort=new&limit=2&max_id={page1[-1]['id']}").json()
    assert [p["id"] for p in page2] == [ids[2], ids[1]]


def test_top_sort_orders_by_score(client):
    a = signup(client, "ana")
    b = signup(client, "beto")
    low = make_post(client, a, "noticias", "Poco votado")
    high = make_post(client, a, "noticias", "Muy votado")
    for h in (a, b):
        client.put(f"{API}/posts/{high['id']}/vote", headers=h, json={"value": 1})
    top = client.get(f"{API}/communities/noticias/posts?sort=top").json()
    assert [p["id"] for p in top] == [high["id"], low["id"]]


def test_deleted_posts_do_not_appear_in_timelines(client):
    h = signup(client, "borrador")
    p = make_post(client, h, "noticias", "Se va")
    client.delete(f"{API}/posts/{p['id']}", headers=h)
    assert client.get(f"{API}/timelines/public").json() == []
