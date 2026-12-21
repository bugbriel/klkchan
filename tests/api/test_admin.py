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


def _id(client, headers):
    return client.get(f"{API}/users/me", headers=headers).json()["id"]


def test_user_search_is_admin_only_and_filters(client):
    a = signup(client, "admin1")
    u = signup(client, "maria")
    signup(client, "pedro")
    make_admin("admin1")
    assert client.get(f"{API}/admin/users", headers=u).status_code == 403
    found = client.get(f"{API}/admin/users?q=mar", headers=a).json()
    assert [x["username"] for x in found] == ["maria"] and found[0]["email"] == "maria@example.com"
    assert [x["username"] for x in client.get(f"{API}/admin/users?status=admins", headers=a).json()] == ["admin1"]


def test_suspension_blocks_login_and_kills_sessions(client):
    a = signup(client, "admin1")
    u = signup(client, "maria")
    make_admin("admin1")
    uid = _id(client, u)
    assert client.post(f"{API}/admin/users/{uid}/suspend", headers=u, json={"reason": "spam"}).status_code == 403
    r = client.post(f"{API}/admin/users/{uid}/suspend", headers=a, json={"reason": "spam reiterado"})
    assert r.status_code == 200 and r.json()["suspended_reason"] == "spam reiterado"
    # su sesión anterior ya no sirve
    assert client.get(f"{API}/users/me", headers=u).status_code == 401
    # no puede volver a entrar, pero el error solo aparece con la contraseña correcta
    bad = client.post(f"{API}/auth/token", data={"username": "maria", "password": "mala"})
    assert bad.status_code == 401
    good = client.post(f"{API}/auth/token", data={"username": "maria", "password": "clave-segura-1"})
    assert good.status_code == 403 and "suspendida" in good.json()["detail"]
    assert [x["username"] for x in client.get(f"{API}/admin/users?status=suspended", headers=a).json()] == ["maria"]
    # al levantar la suspensión puede entrar otra vez
    assert client.post(f"{API}/admin/users/{uid}/unsuspend", headers=a).json()["suspended_at"] is None
    assert client.post(f"{API}/auth/token", data={"username": "maria", "password": "clave-segura-1"}).status_code == 200


def test_admin_guards(client):
    a = signup(client, "admin1")
    b = signup(client, "admin2")
    u = signup(client, "maria")
    make_admin("admin1")
    make_admin("admin2")
    me, other, uid = _id(client, a), _id(client, b), _id(client, u)
    assert client.post(f"{API}/admin/users/{me}/suspend", headers=a, json={"reason": "yo mismo"}).status_code == 400
    assert client.post(f"{API}/admin/users/{me}/role", headers=a, json={"is_admin": False}).status_code == 400
    assert client.post(f"{API}/admin/users/{other}/suspend", headers=a, json={"reason": "otro admin"}).status_code == 400
    assert client.post(f"{API}/admin/users/9999/suspend", headers=a, json={"reason": "no existe"}).status_code == 404
    promoted = client.post(f"{API}/admin/users/{uid}/role", headers=a, json={"is_admin": True})
    assert promoted.json()["is_admin"] is True
    assert client.get(f"{API}/admin/overview", headers=u).status_code == 200
    assert client.post(f"{API}/admin/users/{uid}/role", headers=a, json={"is_admin": False}).json()["is_admin"] is False


def test_audit_log_records_admin_and_moderation_actions(client):
    a = signup(client, "admin1")
    u = signup(client, "maria")
    make_admin("admin1")
    plain = signup(client, "otro")
    uid = _id(client, u)
    post = make_post(client, u, "noticias", "Contenido dudoso")
    client.post(f"{API}/posts/{post['id']}/report", headers=a, json={"reason": "spam evidente"})
    report = client.get(f"{API}/moderation/queue", headers=a).json()[0]
    client.post(f"{API}/reports/{report['id']}/resolve", headers=a, json={"action": "remove"})
    client.post(f"{API}/admin/users/{uid}/suspend", headers=a, json={"reason": "reincidente"})
    client.post(f"{API}/admin/users/{uid}/unsuspend", headers=a)
    client.post(f"{API}/admin/users/{uid}/role", headers=a, json={"is_admin": True})

    assert client.get(f"{API}/admin/audit", headers=plain).status_code == 403
    assert client.get(f"{API}/admin/audit").status_code == 401
    log = client.get(f"{API}/admin/audit", headers=a).json()
    assert [e["action"] for e in log] == ["user.role", "user.unsuspend", "user.suspend", "report.remove"]
    assert all(e["actor"] == "admin1" for e in log)
    sus = next(e for e in log if e["action"] == "user.suspend")
    assert sus["target_label"] == "@maria" and sus["detail"] == "reincidente" and sus["action_label"]
    rem = next(e for e in log if e["action"] == "report.remove")
    assert rem["detail"] == "spam evidente" and "noticias" in rem["target_label"]

    only = client.get(f"{API}/admin/audit?action=user.suspend", headers=a).json()
    assert [e["action"] for e in only] == ["user.suspend"]
    assert len(client.get(f"{API}/admin/audit?q=reincidente", headers=a).json()) == 1


def test_failed_action_leaves_no_audit_entry(client):
    a = signup(client, "admin1")
    make_admin("admin1")
    me = _id(client, a)
    client.post(f"{API}/admin/users/{me}/suspend", headers=a, json={"reason": "yo mismo"})
    assert client.get(f"{API}/admin/audit", headers=a).json() == []


def test_community_admin_moderators_and_archive(client):
    a = signup(client, "admin1")
    owner = signup(client, "fundador")
    m = signup(client, "maria")
    plain = signup(client, "otro")
    make_admin("admin1")
    client.post(f"{API}/communities", headers=owner, json={"slug": "mi-zona", "name": "Mi zona"})
    post = make_post(client, owner, "mi-zona", "Hola zona")

    assert client.get(f"{API}/admin/communities", headers=plain).status_code == 403
    found = client.get(f"{API}/admin/communities?q=zona", headers=a).json()
    assert len(found) == 1 and found[0]["moderators"] == ["fundador"] and found[0]["founder"] == "fundador" and found[0]["post_count"] == 1

    # nombrar moderador (también a quien aún no es miembro) y que pueda moderar
    r = client.post(f"{API}/admin/communities/mi-zona/moderators", headers=a, json={"username": "@maria"})
    assert r.status_code == 200 and r.json()["moderators"] == ["fundador", "maria"]
    assert client.post(f"{API}/admin/communities/mi-zona/moderators", headers=a, json={"username": "maria"}).status_code == 400
    assert client.post(f"{API}/admin/communities/mi-zona/moderators", headers=a, json={"username": "nadie"}).status_code == 404
    client.post(f"{API}/posts/{post['id']}/report", headers=plain, json={"reason": "prueba"})
    assert client.get(f"{API}/communities/mi-zona/reports", headers=m).status_code == 200

    # al fundador no se le quita el cargo; al moderador sí
    assert client.delete(f"{API}/admin/communities/mi-zona/moderators/fundador", headers=a).status_code == 400
    r = client.delete(f"{API}/admin/communities/mi-zona/moderators/maria", headers=a)
    assert r.json()["moderators"] == ["fundador"]
    assert client.get(f"{API}/communities/mi-zona/reports", headers=m).status_code == 403

    # archivar: se oculta del listado público y se cierra a publicaciones y comentarios
    assert client.post(f"{API}/admin/communities/mi-zona/archive", headers=a).json()["archived_at"] is not None
    assert "mi-zona" not in [c["slug"] for c in client.get(f"{API}/communities?limit=100").json()]
    assert client.get(f"{API}/communities/mi-zona").json()["archived"] is True
    assert client.post(f"{API}/communities/mi-zona/posts", headers=owner, json={"title": "Nuevo post"}).status_code == 400
    assert client.post(f"{API}/posts/{post['id']}/comments", headers=owner, json={"body": "hola"}).status_code == 400
    assert client.get(f"{API}/posts/{post['id']}").status_code == 200  # sigue siendo legible
    assert [c["slug"] for c in client.get(f"{API}/admin/communities?status=archived", headers=a).json()] == ["mi-zona"]

    client.post(f"{API}/admin/communities/mi-zona/unarchive", headers=a)
    assert client.post(f"{API}/communities/mi-zona/posts", headers=owner, json={"title": "Ya se puede"}).status_code == 201

    actions = [e["action"] for e in client.get(f"{API}/admin/audit", headers=a).json()]
    assert actions == ["community.unarchive", "community.archive", "community.mod_remove", "community.mod_add"]


def test_admin_sees_report_history_before_sanctioning(client):
    a = signup(client, "admin1")
    owner = signup(client, "fundador")
    victima = signup(client, "victima")
    r1 = signup(client, "rep1")
    make_admin("admin1")
    client.post(f"{API}/communities", headers=owner, json={"slug": "historial", "name": "Historial"})
    good = make_post(client, victima, "historial", "Publicación normal")
    bad = make_post(client, victima, "historial", "Publicación mala")
    for post, action in ((good, "dismiss"), (bad, "remove")):
        rep = client.post(f"{API}/posts/{post['id']}/report", headers=r1, json={"reason": "revisen"}).json()
        client.post(f"{API}/reports/{rep['id']}/resolve", headers=owner, json={"action": action})
    users = {u["username"]: u for u in client.get(f"{API}/admin/users?q=", headers=a).json()}
    v, d = users["victima"], users["rep1"]
    assert v["reports_against_confirmed"] == 1 and v["reports_against_dismissed"] == 1
    assert d["reports_filed_resolved"] == 2 and d["reports_filed_dismissed"] == 1


def test_moderator_cannot_manage_but_founder_can(client):
    a = signup(client, "admin1")
    founder = signup(client, "fundador")
    mod = signup(client, "moderador")
    rando = signup(client, "vecino")
    make_admin("admin1")
    client.post(f"{API}/communities", headers=founder, json={"slug": "equipo", "name": "Equipo"})
    post = make_post(client, rando, "equipo", "Contenido a revisar")

    # el fundador nombra moderador y puede ver y editar
    r = client.post(f"{API}/communities/equipo/moderators", headers=founder, json={"username": "moderador"})
    assert r.status_code == 200 and r.json()["can_manage"] is True
    assert [m["username"] for m in r.json()["members"]] == ["fundador", "moderador"]
    out = client.patch(f"{API}/communities/equipo", headers=founder, json={"description": "Nueva", "rules": ["Sé respetuoso", "  ", "Sin spam"]})
    assert out.status_code == 200 and out.json()["rules"] == ["Sé respetuoso", "Sin spam"]
    assert client.get(f"{API}/communities/equipo", headers=founder).json()["can_manage"] is True

    # el moderador SÍ modera (ve el equipo, elimina contenido) …
    assert client.get(f"{API}/communities/equipo", headers=mod).json()["can_moderate"] is True
    assert client.get(f"{API}/communities/equipo/team", headers=mod).json()["can_manage"] is False
    assert client.delete(f"{API}/posts/{post['id']}", headers=mod).status_code == 204
    # … pero NO gestiona: ni reglas, ni moderadores, ni se nombra a sí mismo fundador
    assert client.patch(f"{API}/communities/equipo", headers=mod, json={"rules": ["Mis reglas"]}).status_code == 403
    assert client.post(f"{API}/communities/equipo/moderators", headers=mod, json={"username": "vecino"}).status_code == 403
    assert client.delete(f"{API}/communities/equipo/moderators/moderador", headers=mod).status_code == 403
    assert client.get(f"{API}/communities/equipo", headers=mod).json()["can_manage"] is False
    # un miembro cualquiera no ve ni el equipo
    assert client.get(f"{API}/communities/equipo/team", headers=rando).status_code == 403
    assert client.patch(f"{API}/communities/equipo", headers=rando, json={"description": "x"}).status_code == 403

    # el fundador retira al moderador (que pierde el acceso); al fundador no se le quita el cargo
    assert client.delete(f"{API}/communities/equipo/moderators/moderador", headers=founder).status_code == 200
    assert client.get(f"{API}/communities/equipo", headers=mod).json()["can_moderate"] is False
    assert client.delete(f"{API}/communities/equipo/moderators/fundador", headers=founder).status_code == 400
    # el admin del sitio puede todo
    assert client.patch(f"{API}/communities/equipo", headers=a, json={"description": "Por admin"}).status_code == 200
    actions = [e["action"] for e in client.get(f"{API}/admin/audit", headers=a).json()]
    assert actions.count("community.edit") == 2 and "community.mod_add" in actions


def test_admin_content_search_remove_restore(client):
    a = signup(client, "admin1")
    owner = signup(client, "fundador")
    autor = signup(client, "vecino")
    plain = signup(client, "otro")
    make_admin("admin1")
    client.post(f"{API}/communities", headers=owner, json={"slug": "contenido", "name": "Contenido"})
    p1 = make_post(client, autor, "contenido", "Oferta de relojes")
    p2 = make_post(client, autor, "contenido", "Fiesta del barrio")
    anon = client.post(f"{API}/communities/contenido/posts", headers=autor, json={"title": "Secreto anónimo", "is_anonymous": True}).json()
    c1 = client.post(f"{API}/posts/{p2['id']}/comments", headers=autor, json={"body": "Qué buena fiesta"}).json()

    assert client.get(f"{API}/admin/content", headers=plain).status_code == 403
    found = client.get(f"{API}/admin/content?q=relojes", headers=a).json()
    assert [x["id"] for x in found] == [p1["id"]] and found[0]["author"] == "vecino" and found[0]["community"] == "contenido"
    anons = client.get(f"{API}/admin/content?q=secreto", headers=a).json()
    assert anons[0]["author"] is None and anons[0]["is_anonymous"] is True  # no se revela al autor anónimo
    comments = client.get(f"{API}/admin/content?kind=comment", headers=a).json()
    assert comments[0]["id"] == c1["id"] and comments[0]["post_id"] == p2["id"]

    # eliminar y restaurar lo que eliminó el personal
    r = client.post(f"{API}/admin/content/post/{p1['id']}/remove", headers=a, json={"reason": "spam comercial"})
    assert r.status_code == 200 and r.json()["deleted"] and r.json()["restorable"]
    assert client.post(f"{API}/admin/content/post/{p1['id']}/remove", headers=a, json={}).status_code == 400
    assert [x["id"] for x in client.get(f"{API}/admin/content?status=deleted", headers=a).json()] == [p1["id"]]
    assert client.post(f"{API}/admin/content/post/{p1['id']}/restore", headers=a, json={"reason": "fue un error"}).json()["deleted"] is False

    # lo que borró su autor NO se restaura
    client.delete(f"{API}/posts/{p2['id']}", headers=autor)
    gone = client.get(f"{API}/admin/content?status=deleted", headers=a).json()
    assert gone[0]["id"] == p2["id"] and gone[0]["restorable"] is False
    assert client.post(f"{API}/admin/content/post/{p2['id']}/restore", headers=a, json={}).status_code == 400

    # un moderador que borra contenido ajeno también queda en la auditoría y se puede restaurar
    client.delete(f"{API}/posts/{anon['id']}", headers=owner)
    assert client.get(f"{API}/admin/content?q=secreto", headers=a).json()[0]["restorable"] is True

    actions = [e["action"] for e in client.get(f"{API}/admin/audit", headers=a).json()]
    assert actions == ["content.remove", "content.restore", "content.remove"]
