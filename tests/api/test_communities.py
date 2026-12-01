from tests.helpers import API, make_post, signup


def test_seed_communities(client):
    rows = client.get(f"{API}/communities?limit=100").json()
    slugs = {c["slug"] for c in rows}
    assert {"politica-rd", "el-desahogo", "santiago", "distrito-nacional"} <= slugs
    provincias = client.get(f"{API}/communities?kind=provincia&limit=100").json()
    assert len(provincias) == 32  # 31 provincias + Distrito Nacional


def test_create_community_makes_creator_admin_and_rejects_duplicates(client):
    h = signup(client, "dueno")
    r = client.post(f"{API}/communities", headers=h, json={"slug": "mi-barrio", "name": "Mi barrio"})
    assert r.status_code == 201 and r.json()["is_member"] is True and r.json()["member_count"] == 1
    again = client.post(f"{API}/communities", headers=h, json={"slug": "mi-barrio", "name": "Otra vez"})
    assert again.status_code == 409


def test_unknown_community_is_404(client):
    assert client.get(f"{API}/communities/no-existe").status_code == 404


def test_membership_and_home_timeline(client):
    h = signup(client, "maria")
    other = signup(client, "pedro")
    make_post(client, other, "el-coro", "Meme del día")
    make_post(client, other, "deportes-rd", "Pelota!")

    assert client.get(f"{API}/timelines/home", headers=h).json() == []
    assert client.post(f"{API}/communities/el-coro/join", headers=h).status_code == 204
    home = client.get(f"{API}/timelines/home", headers=h).json()
    assert [p["community"] for p in home] == ["el-coro"]
    assert client.get(f"{API}/communities/el-coro", headers=h).json()["is_member"] is True
    client.delete(f"{API}/communities/el-coro/join", headers=h)
    assert client.get(f"{API}/timelines/home", headers=h).json() == []


def test_anonymity_can_be_disabled_per_community(client):
    h = signup(client, "usuario")
    client.post(
        f"{API}/communities",
        headers=h,
        json={"slug": "sin-anonimos", "name": "Sin anónimos", "allow_anonymous": False},
    )
    r = client.post(
        f"{API}/communities/sin-anonimos/posts", headers=h, json={"title": "Prueba", "is_anonymous": True}
    )
    assert r.status_code == 400
