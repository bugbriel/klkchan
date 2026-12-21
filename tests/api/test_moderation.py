from tests.helpers import API, make_post, signup


def test_report_and_moderation_flow(client):
    owner = signup(client, "dueno")
    user = signup(client, "vecino")
    client.post(f"{API}/communities", headers=owner, json={"slug": "mi-barrio", "name": "Mi barrio"})
    post = make_post(client, user, "mi-barrio", "Spam spam")

    r = client.post(f"{API}/posts/{post['id']}/report", headers=user, json={"reason": "es spam"})
    assert r.status_code == 201
    dup = client.post(f"{API}/posts/{post['id']}/report", headers=user, json={"reason": "otra vez"})
    assert dup.status_code == 409

    # un usuario normal no ve ni resuelve denuncias
    assert client.get(f"{API}/communities/mi-barrio/reports", headers=user).status_code == 403
    resolve = client.post(f"{API}/reports/{r.json()['id']}/resolve", headers=user, json={"action": "remove"})
    assert resolve.status_code == 403

    reports = client.get(f"{API}/communities/mi-barrio/reports", headers=owner).json()
    assert len(reports) == 1 and "reporter" not in str(reports[0])
    done = client.post(f"{API}/reports/{reports[0]['id']}/resolve", headers=owner, json={"action": "remove"})
    assert done.json()["status"] == "removed"
    assert client.get(f"{API}/posts/{post['id']}").json()["title"] == "[eliminado]"
    assert client.get(f"{API}/communities/mi-barrio/reports", headers=owner).json() == []


def test_dismissing_a_report_keeps_the_content(client):
    owner = signup(client, "dueno")
    user = signup(client, "vecino")
    client.post(f"{API}/communities", headers=owner, json={"slug": "mi-grupo", "name": "Mi grupo"})
    post = make_post(client, user, "mi-grupo", "Contenido válido")
    r = client.post(f"{API}/posts/{post['id']}/report", headers=user, json={"reason": "no me gusta"}).json()
    done = client.post(f"{API}/reports/{r['id']}/resolve", headers=owner, json={"action": "dismiss"})
    assert done.json()["status"] == "dismissed"
    assert client.get(f"{API}/posts/{post['id']}").json()["title"] == "Contenido válido"


def test_moderators_can_delete_but_not_rewrite(client):
    owner = signup(client, "dueno")
    user = signup(client, "vecino")
    client.post(f"{API}/communities", headers=owner, json={"slug": "mi-sector", "name": "Mi sector"})
    post = make_post(client, user, "mi-sector", "De otro")
    assert client.patch(f"{API}/posts/{post['id']}", headers=owner, json={"title": "Reescrito"}).status_code == 403
    assert client.delete(f"{API}/posts/{post['id']}", headers=owner).status_code == 204


def test_moderation_queue_spans_communities_with_context(client):
    owner = signup(client, "dueno")
    user = signup(client, "vecino")
    otro = signup(client, "otro")
    client.post(f"{API}/communities", headers=owner, json={"slug": "barrio-a", "name": "Barrio A"})
    client.post(f"{API}/communities", headers=owner, json={"slug": "barrio-b", "name": "Barrio B"})
    pa = make_post(client, user, "barrio-a", "Post en A")
    pb = make_post(client, user, "barrio-b", "Post en B")
    cm = client.post(f"{API}/posts/{pb['id']}/comments", headers=user, json={"body": "comentario feo"}).json()
    client.post(f"{API}/posts/{pa['id']}/report", headers=user, json={"reason": "spam"})
    client.post(f"{API}/posts/{pa['id']}/report", headers=otro, json={"reason": "también spam"})
    client.post(f"{API}/comments/{cm['id']}/report", headers=otro, json={"reason": "ofensivo"})

    # quien no modera nada no entra
    assert client.get(f"{API}/moderation/queue", headers=user).status_code == 403
    assert client.get(f"{API}/moderation/stats", headers=user).status_code == 403
    assert client.get(f"{API}/moderation/queue").status_code == 401

    q = client.get(f"{API}/moderation/queue", headers=owner).json()
    assert len(q) == 2  # el post denunciado dos veces aparece una sola vez
    assert {r["community"] for r in q} == {"barrio-a", "barrio-b"}
    post_report = next(r for r in q if r["target_type"] == "post")
    assert post_report["excerpt"] == "Post en A" and post_report["report_count"] == 2
    comment_report = next(r for r in q if r["target_type"] == "comment")
    assert comment_report["post_id"] == pb["id"] and comment_report["excerpt"] == "comentario feo"
    assert "reporter" not in str(q)

    st = client.get(f"{API}/moderation/stats", headers=owner).json()
    assert st["open"] == 2 and st["communities"] == ["barrio-a", "barrio-b"]

    client.post(f"{API}/reports/{comment_report['id']}/resolve", headers=owner, json={"action": "remove"})
    assert len(client.get(f"{API}/moderation/queue", headers=owner).json()) == 1
    removed = client.get(f"{API}/moderation/queue?status=removed", headers=owner).json()
    assert len(removed) == 1 and removed[0]["target_deleted"] is True


def test_resolving_content_resolves_all_its_reports(client):
    owner = signup(client, "dueno")
    a = signup(client, "uno")
    b = signup(client, "dos")
    client.post(f"{API}/communities", headers=owner, json={"slug": "barrio-c", "name": "Barrio C"})
    post = make_post(client, a, "barrio-c", "Spam")
    client.post(f"{API}/posts/{post['id']}/report", headers=a, json={"reason": "spam"})
    client.post(f"{API}/posts/{post['id']}/report", headers=b, json={"reason": "spam también"})
    q = client.get(f"{API}/moderation/queue", headers=owner).json()
    assert len(q) == 1 and q[0]["report_count"] == 2
    client.post(f"{API}/reports/{q[0]['id']}/resolve", headers=owner, json={"action": "remove"})
    assert client.get(f"{API}/moderation/queue", headers=owner).json() == []
    assert client.get(f"{API}/moderation/stats", headers=owner).json()["open"] == 0
