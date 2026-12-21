"""Fallos hallados al revisar moderación, panel de admin y permisos."""
from tests.api.test_admin import make_admin
from tests.helpers import API, make_post, signup


def _setup(client, slug="revision"):
    admin = signup(client, "admin1")
    founder = signup(client, "fundador")
    author = signup(client, "vecino")
    reporter = signup(client, "denunciante")
    make_admin("admin1")
    client.post(f"{API}/communities", headers=founder, json={"slug": slug, "name": "Revision"})
    return admin, founder, author, reporter


def _report(client, headers, post):
    return client.post(f"{API}/posts/{post['id']}/report", headers=headers, json={"reason": "revisen"}).json()


def test_author_deleted_content_never_becomes_restorable(client):
    admin, founder, author, reporter = _setup(client)
    post = make_post(client, author, "revision", "Lo borro yo")
    rep = _report(client, reporter, post)
    client.delete(f"{API}/posts/{post['id']}", headers=author)
    client.post(f"{API}/reports/{rep['id']}/resolve", headers=founder, json={"action": "remove"})
    client.delete(f"{API}/posts/{post['id']}", headers=founder)
    r = client.post(f"{API}/admin/content/post/{post['id']}/restore", headers=admin, json={})
    assert r.status_code == 400


def test_resolved_report_cannot_be_resolved_again(client):
    _, founder, author, reporter = _setup(client)
    post = make_post(client, author, "revision", "Publicación válida")
    rep = _report(client, reporter, post)
    client.post(f"{API}/reports/{rep['id']}/resolve", headers=founder, json={"action": "dismiss"})
    again = client.post(f"{API}/reports/{rep['id']}/resolve", headers=founder, json={"action": "remove"})
    assert again.status_code == 409


def test_removing_from_panel_closes_open_reports(client):
    admin, founder, author, reporter = _setup(client)
    post = make_post(client, author, "revision", "Spam")
    _report(client, reporter, post)
    client.post(f"{API}/admin/content/post/{post['id']}/remove", headers=admin, json={"reason": "spam"})
    assert client.get(f"{API}/moderation/queue", headers=founder).json() == []


def test_moderator_delete_closes_open_reports(client):
    _, founder, author, reporter = _setup(client)
    post = make_post(client, author, "revision", "Spam")
    _report(client, reporter, post)
    client.delete(f"{API}/posts/{post['id']}", headers=founder)
    assert client.get(f"{API}/moderation/queue", headers=founder).json() == []


def test_history_does_not_reveal_anonymous_authors(client):
    admin, founder, author, reporter = _setup(client)
    post = client.post(f"{API}/communities/revision/posts", headers=author, json={"title": "Anónimo", "is_anonymous": True}).json()
    _report(client, reporter, post)
    client.post(f"{API}/admin/content/post/{post['id']}/remove", headers=admin, json={"reason": "x"})
    users = {u["username"]: u for u in client.get(f"{API}/admin/users", headers=admin).json()}
    v = users["vecino"]
    assert v["reports_against_confirmed"] + v["reports_against_open"] + v["reports_against_dismissed"] == 0


def test_founder_cannot_leave_and_lose_the_community(client):
    _, founder, _, _ = _setup(client)
    assert client.delete(f"{API}/communities/revision/join", headers=founder).status_code == 400
    assert client.get(f"{API}/communities/revision", headers=founder).json()["can_manage"] is True


def test_archived_community_is_not_trending(client):
    admin, _, author, _ = _setup(client)
    make_post(client, author, "revision", "Actividad")
    client.post(f"{API}/admin/communities/revision/archive", headers=admin)
    assert "revision" not in [c["slug"] for c in client.get(f"{API}/trends/communities").json()]


def test_inputs_that_would_break_postgres(client):
    _, founder, author, _ = _setup(client)
    post = make_post(client, author, "revision", "Publicación")
    long_rules = [f"{i} " + "x" * 195 for i in range(15)]
    assert client.patch(f"{API}/communities/revision", headers=founder, json={"rules": long_rules}).status_code == 400
    assert client.post(f"{API}/posts/{post['id']}/comments", headers=author, json={"body": "hola", "parent_id": 0}).status_code == 422
    assert client.get(f"{API}/communities?offset=-1").status_code == 422
    assert client.get(f"{API}/communities?limit=-5").status_code == 422


def test_comment_count_and_score_stay_correct(client):
    _, _, author, reporter = _setup(client)
    post = make_post(client, author, "revision", "Contador")
    for body in ("uno", "dos"):
        client.post(f"{API}/posts/{post['id']}/comments", headers=author, json={"body": body})
    client.put(f"{API}/posts/{post['id']}/vote", headers=reporter, json={"value": 1})
    out = client.get(f"{API}/posts/{post['id']}").json()
    assert out["comment_count"] == 2 and out["score"] >= 1
