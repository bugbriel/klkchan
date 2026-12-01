from app.config import settings

from .conftest import signup

API = "/api/v1"


def _post(client, h, slug="noticias", title="Titular", **extra):
    r = client.post(f"{API}/communities/{slug}/posts", headers=h, json={"title": title, **extra})
    assert r.status_code == 201, r.text
    return r.json()


def test_notifications_for_comments_and_replies(client):
    ana = signup(client, "ana")
    beto = signup(client, "beto")
    post = _post(client, ana)

    # beto comenta -> ana recibe "comment"; ana responde -> beto recibe "reply"
    c = client.post(f"{API}/posts/{post['id']}/comments", headers=beto, json={"body": "hola"}).json()
    client.post(
        f"{API}/posts/{post['id']}/comments", headers=ana, json={"body": "gracias", "parent_id": c["id"]}
    )
    # comentar lo propio no notifica
    client.post(f"{API}/posts/{post['id']}/comments", headers=ana, json={"body": "yo mismo"})

    ana_n = client.get(f"{API}/notifications", headers=ana).json()
    beto_n = client.get(f"{API}/notifications", headers=beto).json()
    assert [n["kind"] for n in ana_n] == ["comment"]
    assert [n["kind"] for n in beto_n] == ["reply"]
    assert client.get(f"{API}/notifications/unread-count", headers=ana).json() == {"count": 1}

    # nadie más puede marcarla como leída
    assert client.post(f"{API}/notifications/{ana_n[0]['id']}/read", headers=beto).status_code == 404
    client.post(f"{API}/notifications/read", headers=ana)
    assert client.get(f"{API}/notifications/unread-count", headers=ana).json() == {"count": 0}


def test_anonymous_comment_notification_does_not_leak_actor(client):
    ana = signup(client, "ana")
    beto = signup(client, "beto")
    post = _post(client, ana, slug="confesiones")
    client.post(
        f"{API}/posts/{post['id']}/comments", headers=beto, json={"body": "x", "is_anonymous": True}
    )
    n = client.get(f"{API}/notifications", headers=ana).json()[0]
    assert "beto" not in str(n)


def test_report_and_moderation(client):
    owner = signup(client, "dueno")
    user = signup(client, "vecino")
    client.post(f"{API}/communities", headers=owner, json={"slug": "mi-barrio", "name": "Mi barrio"})
    post = _post(client, user, slug="mi-barrio", title="Spam spam")

    r = client.post(f"{API}/posts/{post['id']}/report", headers=user, json={"reason": "es spam"})
    assert r.status_code == 201
    assert client.post(f"{API}/posts/{post['id']}/report", headers=user, json={"reason": "otra vez"}).status_code == 409

    # un usuario normal no ve ni resuelve denuncias
    assert client.get(f"{API}/communities/mi-barrio/reports", headers=user).status_code == 403
    assert client.post(f"{API}/reports/{r.json()['id']}/resolve", headers=user, json={"action": "remove"}).status_code == 403

    reports = client.get(f"{API}/communities/mi-barrio/reports", headers=owner).json()
    assert len(reports) == 1 and "reporter" not in str(reports[0])
    done = client.post(f"{API}/reports/{reports[0]['id']}/resolve", headers=owner, json={"action": "remove"})
    assert done.json()["status"] == "removed"
    assert client.get(f"{API}/posts/{post['id']}").json()["title"] == "[eliminado]"
    assert client.get(f"{API}/communities/mi-barrio/reports", headers=owner).json() == []


def test_reputation_levels_and_badges(client):
    h = signup(client, "fundador")
    assert client.get(f"{API}/users/fundador").json()["level"] == "Novato"
    client.post(f"{API}/communities", headers=h, json={"slug": "mi-grupo", "name": "Mi grupo"})
    voter = signup(client, "votante")
    post = _post(client, h, slug="mi-grupo")
    client.put(f"{API}/posts/{post['id']}/vote", headers=voter, json={"value": 1})
    for _ in range(9):
        _post(client, h, slug="mi-grupo")
    prof = client.get(f"{API}/users/fundador").json()
    assert prof["karma"] == 1 and prof["post_count"] == 10
    assert set(prof["badges"]) == {"Fundador", "Publicador"}


def test_upload_validates_real_image_bytes(client, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    h = signup(client, "fotografo")
    png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32

    r = client.post(f"{API}/uploads", headers=h, files={"file": ("a.png", png, "image/png")})
    assert r.status_code == 201
    name = r.json()["url"].removeprefix("/media/")
    assert name.endswith(".png") and (tmp_path / name).exists()

    # contenido que no es imagen, aunque diga ser PNG
    bad = client.post(
        f"{API}/uploads", headers=h, files={"file": ("x.png", b"<script>alert(1)</script>", "image/png")}
    )
    assert bad.status_code == 415
    # requiere sesión
    assert client.post(f"{API}/uploads", files={"file": ("a.png", png, "image/png")}).status_code == 401
    # límite de tamaño
    monkeypatch.setattr(settings, "max_upload_bytes", 10)
    assert client.post(f"{API}/uploads", headers=h, files={"file": ("a.png", png, "image/png")}).status_code == 413
