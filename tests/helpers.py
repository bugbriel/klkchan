API = "/api/v1"


def signup(client, username, password="clave-segura-1"):
    """Registra un usuario, inicia sesión y devuelve las cabeceras de autenticación."""
    r = client.post(
        f"{API}/auth/register",
        json={"username": username, "email": f"{username}@example.com", "password": password},
    )
    assert r.status_code == 201, r.text
    r = client.post(f"{API}/auth/token", data={"username": username, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def make_post(client, headers, slug="noticias", title="Titular", body="", **extra):
    r = client.post(
        f"{API}/communities/{slug}/posts",
        headers=headers,
        json={"title": title, "body": body, **extra},
    )
    assert r.status_code == 201, r.text
    return r.json()
