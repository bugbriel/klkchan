from tests.helpers import API, make_post, signup
from app.api.deps import get_db
from app.main import app
from app.models import Notification


def test_notifications_for_comments_and_replies(client):
    ana = signup(client, "ana")
    beto = signup(client, "beto")
    post = make_post(client, ana)
    base = f"{API}/posts/{post['id']}/comments"

    c = client.post(base, headers=beto, json={"body": "hola"}).json()
    client.post(base, headers=ana, json={"body": "gracias", "parent_id": c["id"]})
    client.post(base, headers=ana, json={"body": "yo mismo"})  # comentar lo propio no notifica

    ana_n = client.get(f"{API}/notifications", headers=ana).json()
    beto_n = client.get(f"{API}/notifications", headers=beto).json()
    assert [n["kind"] for n in ana_n] == ["comment"]
    assert [n["kind"] for n in beto_n] == ["reply"]
    assert client.get(f"{API}/notifications/unread-count", headers=ana).json() == {"count": 1}

    # nadie más puede marcarla como leída
    assert client.post(f"{API}/notifications/{ana_n[0]['id']}/read", headers=beto).status_code == 404
    client.post(f"{API}/notifications/read", headers=ana)
    assert client.get(f"{API}/notifications/unread-count", headers=ana).json() == {"count": 0}


def test_anonymous_comment_notification_does_not_leak_the_actor(client):
    ana = signup(client, "ana")
    beto = signup(client, "beto")
    post = make_post(client, ana, "confesiones")
    client.post(f"{API}/posts/{post['id']}/comments", headers=beto, json={"body": "x", "is_anonymous": True})
    n = client.get(f"{API}/notifications", headers=ana).json()[0]
    assert "beto" not in str(n)


def test_read_filter_pagination_and_validation(client):
    ana = signup(client, "ana")
    beto = signup(client, "beto")
    post = make_post(client, ana)
    for body in ("uno", "dos", "tres"):
        assert client.post(f"{API}/posts/{post['id']}/comments", headers=beto, json={"body": body}).status_code == 201
    url = f"{API}/notifications"
    assert client.get(url).status_code == 401
    items = client.get(url, headers=ana).json()
    assert [n["id"] for n in items] == sorted((n["id"] for n in items), reverse=True)
    assert client.get(url, headers=ana, params={"limit": 1, "offset": 1}).json() == items[1:2]
    assert client.get(url, headers=ana, params={"limit": 101}).json() == items
    for params in ({"limit": 0}, {"offset": -1}):
        assert client.get(url, headers=ana, params=params).status_code == 422
    target = f"{url}/{items[0]['id']}/read"
    assert client.post(target, headers=beto).status_code == 404
    assert client.post(f"{url}/999999/read", headers=ana).status_code == 404
    assert client.post(target, headers=ana).status_code == 204
    assert client.post(target, headers=ana).status_code == 204
    assert len(client.get(url, headers=ana, params={"unread_only": "true"}).json()) == 2
    for _ in range(2):
        assert client.post(f"{url}/read", headers=ana).status_code == 204
    assert client.get(f"{url}/unread-count", headers=ana).json() == {"count": 0}


def test_deleted_content_is_not_listed_or_counted(client):
    ana = signup(client, "ana")
    beto = signup(client, "beto")
    post = make_post(client, ana)
    comment = client.post(f"{API}/posts/{post['id']}/comments", headers=beto, json={"body": "hola"}).json()
    notification = client.get(f"{API}/notifications", headers=ana).json()[0]
    assert client.delete(f"{API}/comments/{comment['id']}", headers=beto).status_code == 204
    assert client.get(f"{API}/notifications", headers=ana).json() == []
    assert client.get(f"{API}/notifications/unread-count", headers=ana).json() == {"count": 0}
    assert client.post(f"{API}/notifications/{notification['id']}/read", headers=ana).status_code == 404


def test_deleted_post_and_comment_stay_hidden_during_read_all(client):
    ana, beto = signup(client, "ana"), signup(client, "beto")
    deleted_post, deleted_comment_post, visible_post = (make_post(client, ana, title=title) for title in ("deleted post", "deleted comment", "visible"))
    comments = [client.post(f"{API}/posts/{post['id']}/comments", headers=beto, json={"body": "hello"}).json() for post in (deleted_post, deleted_comment_post, visible_post)]
    notices = client.get(f"{API}/notifications", headers=ana).json()
    ids = {n["post_id"]: n["id"] for n in notices}
    assert client.delete(f"{API}/posts/{deleted_post['id']}", headers=ana).status_code == 204
    assert client.delete(f"{API}/comments/{comments[1]['id']}", headers=beto).status_code == 204
    assert [n["id"] for n in client.get(f"{API}/notifications", headers=ana).json()] == [ids[visible_post["id"]]]
    assert client.get(f"{API}/notifications/unread-count", headers=ana).json() == {"count": 1}
    for post in (deleted_post, deleted_comment_post):
        assert client.post(f"{API}/notifications/{ids[post['id']]}/read", headers=ana).status_code == 404
    assert client.post(f"{API}/notifications/read", headers=ana).status_code == 204
    assert client.get(f"{API}/notifications/unread-count", headers=ana).json() == {"count": 0}
    generator = app.dependency_overrides[get_db]()
    db = next(generator)
    try:
        assert not db.get(Notification, ids[deleted_post["id"]]).read
        assert not db.get(Notification, ids[deleted_comment_post["id"]]).read
        assert db.get(Notification, ids[visible_post["id"]]).read
    finally:
        generator.close()


def test_cursor_and_unread_filter_over_multiple_pages_with_insertion(client):
    ana = signup(client, "ana")
    post = make_post(client, ana)
    user_id = client.get(f"{API}/users/me", headers=ana).json()["id"]
    generator = app.dependency_overrides[get_db]()
    db = next(generator)
    try:
        db.add_all([Notification(user_id=user_id, kind="comment", post_id=post["id"], read=i % 3 == 0) for i in range(125)])
        db.commit()
        url = f"{API}/notifications"
        first = client.get(url, headers=ana, params={"limit": 30, "unread_only": True}).json()
        db.add(Notification(user_id=user_id, kind="comment", post_id=post["id"], read=False))
        db.commit()
        results = first[:]
        while len(results) % 30 == 0:
            page = client.get(url, headers=ana, params={"limit": 30, "unread_only": True, "before_id": results[-1]["id"]}).json()
            if not page:
                break
            results.extend(page)
            if len(page) < 30:
                break
        ids = [n["id"] for n in results]
        assert len(ids) == 83 and ids == sorted(set(ids), reverse=True)
        assert all(not n["read"] for n in results)
        assert client.get(f"{url}/unread-count", headers=ana).json()["count"] == 84
        assert len(client.get(url, headers=ana, params={"limit": 500}).json()) == 100
    finally:
        generator.close()


def test_notification_openapi_contract(client):
    operation = client.get("/openapi.json").json()["paths"][f"{API}/notifications"]["get"]
    params = {p["name"]: p["schema"] for p in operation["parameters"]}
    assert params["limit"]["default"] == 30 and params["offset"]["default"] == 0
    assert params["unread_only"]["default"] is False
    assert "maximum" not in params["limit"]
    assert "before_id" in params
    assert "200" in operation["responses"]


def test_retry_after_is_exposed_to_browser(client):
    from app.core.config import settings
    response = client.get(f"{API}/notifications", headers={"Origin": settings.cors_origins[0]})
    assert response.status_code == 401
    assert "retry-after" in response.headers["access-control-expose-headers"].lower()


def test_concurrent_reads_are_idempotent(tmp_path):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from app.core.database import Base
    from app.models import Community, Post, User
    from app.services import notifications

    engine = create_engine(f"sqlite:///{(tmp_path / 'notifications.db').as_posix()}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, expire_on_commit=False)
    with Session.begin() as db:
        user = User(username="owner", email="owner@example.com", password_hash="unused")
        community = Community(slug="test", name="Test", kind="tema")
        db.add_all([user, community]); db.flush()
        post = Post(community_id=community.id, author_id=user.id, title="Test")
        db.add(post); db.flush()
        notice = Notification(user_id=user.id, post_id=post.id, kind="comment")
        db.add(notice); db.flush()
        user_id, post_id, notice_id = user.id, post.id, notice.id

    def pair(operations):
        barrier = Barrier(2)
        def run(operation):
            with Session() as db:
                owner = db.get(User, user_id)
                barrier.wait(timeout=10)
                if operation == "one": notifications.mark_read(db, owner, notice_id)
                else: notifications.mark_all_read(db, owner)
        with ThreadPoolExecutor(max_workers=2) as pool:
            list(pool.map(run, operations))

    pair(["one", "one"])
    with Session.begin() as db:
        assert notifications.unread_count(db, db.get(User, user_id)) == 0
        db.get(Notification, notice_id).read = False
    pair(["one", "all"])
    with Session.begin() as db:
        owner = db.get(User, user_id)
        assert notifications.unread_count(db, owner) == 0
        db.add(Notification(user_id=user_id, post_id=post_id, kind="comment"))
    with Session() as db:
        assert notifications.unread_count(db, db.get(User, user_id)) == 1
    engine.dispose()


def test_notifications_show_title_and_excerpt(client):
    ana = signup(client, "ana")
    beto = signup(client, "beto")
    post = make_post(client, ana)
    client.post(f"{API}/posts/{post['id']}/comments", headers=beto, json={"body": "me   gusta\nmucho " + "a" * 200})
    n = client.get(f"{API}/notifications", headers=ana).json()[0]
    assert n["post_title"] == post["title"]
    assert n["excerpt"].startswith("me gusta mucho") and len(n["excerpt"]) <= 100
