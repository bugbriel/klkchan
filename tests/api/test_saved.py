from tests.helpers import API, make_post, signup


def test_save_and_unsave_post(client):
    a = signup(client, "ana")
    b = signup(client, "beto")
    post = make_post(client, a, "tecnologia-rd")
    url = f"{API}/posts/{post['id']}/save"
    assert client.put(url).status_code == 401
    assert client.put(url, headers=b).status_code == 204
    assert client.put(url, headers=b).status_code == 204  # idempotente
    assert client.get(f"{API}/posts/{post['id']}", headers=b).json()["saved"] is True
    assert client.get(f"{API}/posts/{post['id']}", headers=a).json()["saved"] is False
    mine = client.get(f"{API}/posts/saved/mine", headers=b).json()
    assert [p["id"] for p in mine] == [post["id"]]
    assert client.delete(url, headers=b).status_code == 204
    assert client.get(f"{API}/posts/saved/mine", headers=b).json() == []


def test_save_missing_post_is_404(client):
    a = signup(client, "ana")
    assert client.put(f"{API}/posts/9999/save", headers=a).status_code == 404


def test_list_my_communities(client):
    a = signup(client, "ana")
    assert client.get(f"{API}/communities?mine=true").json() == []
    assert client.post(f"{API}/communities/noticias/join", headers=a).status_code == 204
    mine = client.get(f"{API}/communities?mine=true", headers=a).json()
    assert [c["slug"] for c in mine] == ["noticias"]
