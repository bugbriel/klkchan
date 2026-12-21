from tests.api.test_admin import make_admin
from tests.helpers import API, make_post, signup

DEFAULTS = {"announcement": "", "registrations_open": True, "read_only": False, "report_daily_limit": 10,
            "report_flag_min": 3, "report_flag_percent": 70, "report_block_min": 8, "report_block_percent": 90}


def test_settings_are_admin_only_and_enforced(client):
    a = signup(client, "admin1")
    u = signup(client, "vecino")
    r = signup(client, "denunciante")
    make_admin("admin1")
    client.post(f"{API}/communities", headers=a, json={"slug": "ajustes", "name": "Ajustes"})
    post = make_post(client, u, "ajustes", "Uno")
    two = make_post(client, u, "ajustes", "Dos")

    assert client.get(f"{API}/admin/settings", headers=u).status_code == 403
    assert client.put(f"{API}/admin/settings", headers=u, json=DEFAULTS).status_code == 403
    assert client.get(f"{API}/admin/settings", headers=a).json() == DEFAULTS
    bad = {**DEFAULTS, "report_block_percent": 60}
    assert client.put(f"{API}/admin/settings", headers=a, json=bad).status_code == 422

    new = {**DEFAULTS, "announcement": "Mantenimiento hoy", "read_only": True, "registrations_open": False, "report_daily_limit": 1}
    assert client.put(f"{API}/admin/settings", headers=a, json=new).json() == new
    assert client.get(f"{API}/site").json() == {"announcement": "Mantenimiento hoy", "registrations_open": False, "read_only": True}

    # solo lectura: el usuario normal no publica ni comenta; el admin sí
    assert client.post(f"{API}/communities/ajustes/posts", headers=u, json={"title": "No puedo"}).status_code == 403
    assert client.post(f"{API}/posts/{post['id']}/comments", headers=u, json={"body": "no"}).status_code == 403
    assert client.post(f"{API}/communities/ajustes/posts", headers=a, json={"title": "Aviso oficial"}).status_code == 201
    # registro cerrado
    assert client.post(f"{API}/auth/register", json={"username": "nuevo", "email": "nuevo@example.com", "password": "clave-larga-123"}).status_code == 403
    # límite diario configurable
    assert client.post(f"{API}/posts/{post['id']}/report", headers=r, json={"reason": "spam"}).status_code == 201
    assert client.post(f"{API}/posts/{two['id']}/report", headers=r, json={"reason": "spam"}).status_code == 409

    actions = [e["action"] for e in client.get(f"{API}/admin/audit", headers=a).json()]
    assert actions == ["settings.update"]


def test_queue_filters_by_community_and_lists_reasons(client):
    owner = signup(client, "dueno")
    other_owner = signup(client, "otrodueno")
    u = signup(client, "vecino")
    r1 = signup(client, "uno")
    r2 = signup(client, "dos")
    client.post(f"{API}/communities", headers=owner, json={"slug": "cola-a", "name": "Cola A"})
    client.post(f"{API}/communities", headers=other_owner, json={"slug": "cola-b", "name": "Cola B"})
    p = make_post(client, u, "cola-a", "Denunciado")
    client.post(f"{API}/posts/{p['id']}/report", headers=r1, json={"reason": "spam"})
    client.post(f"{API}/posts/{p['id']}/report", headers=r2, json={"reason": "insulta"})
    row = client.get(f"{API}/moderation/queue?community=cola-a", headers=owner).json()[0]
    assert row["reasons"] == ["insulta", "spam"]
    assert client.get(f"{API}/moderation/queue?community=cola-b", headers=owner).status_code == 403
