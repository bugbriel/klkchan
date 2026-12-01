from tests.helpers import API, make_post, signup


def test_reputation_levels_and_badges(client):
    h = signup(client, "fundador")
    assert client.get(f"{API}/users/fundador").json()["level"] == "Novato"
    client.post(f"{API}/communities", headers=h, json={"slug": "mi-grupo", "name": "Mi grupo"})
    voter = signup(client, "votante")
    post = make_post(client, h, "mi-grupo")
    client.put(f"{API}/posts/{post['id']}/vote", headers=voter, json={"value": 1})
    for _ in range(9):
        make_post(client, h, "mi-grupo")
    prof = client.get(f"{API}/users/fundador").json()
    assert prof["karma"] == 1 and prof["post_count"] == 10
    assert set(prof["badges"]) == {"Fundador", "Publicador"}


def test_update_profile(client):
    h = signup(client, "perfil")
    r = client.patch(f"{API}/users/me", headers=h, json={"display_name": "Perfil RD", "bio": "Hola"})
    assert r.status_code == 200 and r.json()["display_name"] == "Perfil RD"
    assert client.get(f"{API}/users/perfil").json()["bio"] == "Hola"


def test_unknown_user_is_404_and_public_profile_has_no_email(client):
    assert client.get(f"{API}/users/nadie").status_code == 404
    signup(client, "visible")
    assert "email" not in client.get(f"{API}/users/visible").json()
