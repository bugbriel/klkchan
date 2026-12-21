from sqlalchemy import update

from app.api.deps import get_db
from app.main import app
from app.models import User
from tests.helpers import API, make_post, signup


def make_admin(username: str) -> None:
    gen = app.dependency_overrides[get_db]()
    db = next(gen)
    db.execute(update(User).where(User.username == username).values(is_admin=True))
    db.commit()
    gen.close()


def test_overview_is_admin_only(client):
    a = signup(client, "admin1")
    u = signup(client, "normal")
    assert client.get(f"{API}/admin/overview").status_code == 401
    assert client.get(f"{API}/admin/overview", headers=u).status_code == 403
    make_admin("admin1")
    assert client.get(f"{API}/admin/overview", headers=a).status_code == 200


def test_overview_counts(client):
    a = signup(client, "admin1")
    u = signup(client, "normal")
    make_admin("admin1")
    p = make_post(client, u, "noticias", "Algo")
    client.post(f"{API}/posts/{p['id']}/comments", headers=u, json={"body": "hola"})
    client.post(f"{API}/posts/{p['id']}/report", headers=a, json={"reason": "prueba"})
    o = client.get(f"{API}/admin/overview", headers=a).json()
    assert o["users"] == 2 and o["posts"] == 1 and o["comments"] == 1 and o["open_reports"] == 1
    assert o["posts_24h"] == 1 and o["pending_campaigns"] == 0
    assert len(o["last_7_days"]) == 7 and o["last_7_days"][-1]["posts"] == 1
