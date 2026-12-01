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
