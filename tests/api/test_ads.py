"""QA ads API, ownership and file-backed DB concurrency (no shared connection)."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select, func, update, event as sa_event
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from app.api.deps import get_db
from app.core.config import settings
from app.core.database import Base
from app.main import app
from app.models import User, Community, AdsCompany, AdsCampaign, AdsCharge, AdsEvent, AdsDelivery
from app.services import ads
from app.services.seed import seed_communities
from tests.helpers import signup

A = '/api/v1/ads'


@pytest.fixture
def qa(tmp_path, monkeypatch):
    engine = create_engine('sqlite:///' + (tmp_path / 'ads.db').as_posix(), connect_args={'check_same_thread': False, 'timeout': 30})
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, autoflush=False, expire_on_commit=False)
    def override():
        with factory() as db:
            yield db
    app.dependency_overrides[get_db] = override
    c = TestClient(app)
    with factory() as db:
        seed_communities(db)
    headers = {name: signup(c, name) for name in ('owner', 'viewer', 'viewer2', 'outsider', 'reviewer')}
    with factory() as db:
        ids = dict(db.execute(select(User.username, User.id)).all())
        db.execute(update(User).where(User.id == ids['reviewer']).values(is_admin=True))
        communities = list(db.scalars(select(Community.id).order_by(Community.id).limit(2)))
        db.commit()
    monkeypatch.setattr(settings, 'app_env', 'qa')
    monkeypatch.setattr(settings, 'ads_qa_enabled', True)
    monkeypatch.setattr(settings, 'ads_qa_user_ids', list(ids.values()))
    clock = [2000000000.0]
    monkeypatch.setattr(ads, 'now', lambda: clock[0])
    yield c, headers, factory, communities, clock, ids
    c.close()
    app.dependency_overrides.clear()
    engine.dispose()


def content(qa, budget=10, targets=None):
    _, _, _, communities, clock, _ = qa
    return dict(title='Anuncio de prueba', image_url='https://example.com/coffee.png', destination_url='https://example.com/shop',
        community_ids=targets or communities, starts_at=datetime.fromtimestamp(clock[0]-10, timezone.utc).isoformat(),
        ends_at=datetime.fromtimestamp(clock[0]+3600, timezone.utc).isoformat(), budget_credits=budget)


def campaign(qa, budget=10, balance=10, targets=None):
    c, h, _, _, _, _ = qa
    company = c.get(A + '/company', headers=h['owner'])
    if company.status_code == 404:
        company = c.post(A + '/company', headers=h['owner'], json={'name': 'Empresa QA'})
        assert company.status_code == 201
    if balance:
        assert c.post(A + f"/admin/companies/{company.json()['id']}/test-credit", headers=h['reviewer'], json={'request_id': str(uuid4()), 'credits': balance}).status_code == 200
    r = c.post(A + '/campaigns', headers=h['owner'], json=content(qa, budget, targets))
    assert r.status_code == 201, r.text
    draft = r.json()
    pending = c.post(A + f"/campaigns/{draft['id']}/submit", headers=h['owner'], json={'expected_revision': draft['revision']})
    assert pending.status_code == 200
    r = c.post(A + f"/admin/campaigns/{draft['id']}/review", headers=h['reviewer'], json={'expected_revision': pending.json()['revision'], 'decision': 'approve'})
    assert r.status_code == 200, r.text
    return r.json()


def serve(qa, viewer='viewer', community=None):
    c, h, _, communities, _, _ = qa
    r = c.post(A + '/serve', headers=h[viewer], json={'community_id': community or communities[0]})
    assert r.status_code == 200, r.text
    assert r.json() is not None
    return r.json()['delivery_id']


def ready(qa, delivery, viewer='viewer'):
    c, h, _, _, clock, _ = qa
    attempt = str(uuid4())
    assert c.post(A + f'/deliveries/{delivery}/view-start', headers=h[viewer], json={'attempt_id': attempt}).status_code == 204
    clock[0] += 1.1
    return {'kind': 'impression', 'attempt_id': attempt, 'visible_ms': 1100, 'visible_fraction': .5, 'tab_active': True}


def send(qa, delivery, body, viewer='viewer'):
    c, h, *_ = qa
    return c.post(A + f'/deliveries/{delivery}/events', headers=h[viewer], json=body)


def test_serving_preview_and_click_do_not_bill(qa):
    c, h, _, _, _, _ = qa
    p = campaign(qa)
    d = serve(qa)
    # Merely serving a card never creates a view/charge; clicks are independent.
    metrics = c.get(A + f"/campaigns/{p['id']}/metrics", headers=h['owner']).json()
    assert metrics == dict(impressions=0, unique_accounts=0, clicks=0, charged_accounts=0, spent_credits=0, budget_credits=10)
    assert send(qa, d, {'kind': 'click'}).json() == {'processed': True, 'charged_credits': 0}
    assert send(qa, d, {'kind': 'click'}).json() == {'processed': False, 'charged_credits': 0}
    metrics = c.get(A + f"/campaigns/{p['id']}/metrics", headers=h['owner']).json()
    assert metrics['clicks'] == 1 and metrics['spent_credits'] == 0 and metrics['impressions'] == 0


def test_duplicates_and_cross_community_unique_charge(qa):
    c, h, _, communities, _, _ = qa
    p = campaign(qa)
    d = serve(qa)
    body = ready(qa, d)
    assert send(qa, d, body).json() == {'processed': True, 'charged_credits': 1}
    assert send(qa, d, body).json() == {'processed': False, 'charged_credits': 0}
    another = serve(qa, community=communities[1])
    assert send(qa, another, ready(qa, another)).json() == {'processed': True, 'charged_credits': 0}
    metrics = c.get(A + f"/campaigns/{p['id']}/metrics", headers=h['owner']).json()
    assert metrics['impressions'] == 2 and metrics['unique_accounts'] == metrics['charged_accounts'] == metrics['spent_credits'] == 1
    assert c.get(A + '/company', headers=h['owner']).json()['balance_credits'] == 9
    assert 'user_id' not in str(metrics)


@pytest.mark.parametrize('which', ['budget', 'wallet'])
def test_concurrent_last_credit(qa, which):
    c, h, factory, _, _, _ = qa
    p = campaign(qa, budget=1 if which == 'budget' else 10, balance=1 if which == 'wallet' else 10)
    d1, d2 = serve(qa), serve(qa, 'viewer2')
    b1, b2 = ready(qa, d1), ready(qa, d2, 'viewer2')
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda args: send(qa, *args).status_code, [(d1, b1, 'viewer'), (d2, b2, 'viewer2')]))
    assert sorted(results) == [200, 409]
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(AdsCharge)) == 1
        assert db.scalar(select(func.count()).select_from(AdsEvent)) == 1
        assert db.get(AdsCampaign, p['id']).spent_credits == 1
        assert db.get(AdsCompany, p['company_id']).balance_credits == (0 if which == 'wallet' else 9)


def test_concurrent_wallet_across_campaigns(qa):
    c, h, factory, communities, _, _ = qa
    p1 = campaign(qa, balance=1, targets=[communities[0]])
    p2 = campaign(qa, balance=0, targets=[communities[1]])
    d1, d2 = serve(qa, community=communities[0]), serve(qa, 'viewer2', communities[1])
    b1, b2 = ready(qa, d1), ready(qa, d2, 'viewer2')
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda args: send(qa, *args).status_code, [(d1, b1, 'viewer'), (d2, b2, 'viewer2')]))
    assert sorted(results) == [200, 409]
    with factory() as db:
        assert db.scalar(select(func.sum(AdsCampaign.spent_credits))) == 1
        assert db.get(AdsCompany, p1['company_id']).balance_credits == 0
        assert p1['id'] != p2['id']


def test_concurrent_same_account_different_devices(qa):
    c, h, factory, communities, _, _ = qa
    campaign(qa)
    d1, d2 = serve(qa), serve(qa, community=communities[1])
    b1, b2 = ready(qa, d1), ready(qa, d2)
    device = TestClient(app)
    token = device.post('/api/v1/auth/token', data={'username': 'viewer', 'password': 'clave-segura-1'}).json()['access_token']
    def first():
        return send(qa, d1, b1).json()
    def second():
        return device.post(A + f'/deliveries/{d2}/events', headers={'Authorization': 'Bearer ' + token}, json=b2).json()
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = [f.result() for f in [pool.submit(first), pool.submit(second)]]
    assert all(r['processed'] for r in results)
    assert sum(r['charged_credits'] for r in results) == 1
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(AdsCharge)) == 1
        assert db.scalar(select(func.count()).select_from(AdsEvent)) == 2


def test_concurrent_replay_same_event(qa):
    campaign(qa)
    delivery = serve(qa)
    body = ready(qa, delivery)
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: send(qa, delivery, body).json(), range(2)))
    assert sum(r['processed'] for r in results) == sum(r['charged_credits'] for r in results) == 1


@pytest.mark.parametrize('state', ['paused', 'expired', 'not-started'])
def test_inactive_campaign_rejects_events(qa, state):
    c, h, factory, communities, clock, _ = qa
    p = campaign(qa)
    d = serve(qa)
    body = ready(qa, d)
    if state == 'paused':
        assert c.post(A + f"/campaigns/{p['id']}/pause", headers=h['owner'], json={'expected_revision': p['revision']}).status_code == 200
    elif state == 'expired':
        clock[0] += 3601
    else:
        with factory() as db:
            db.execute(update(AdsCampaign).values(starts_at=clock[0]+10))
            db.commit()
    assert send(qa, d, body).status_code == 409
    assert send(qa, d, {'kind': 'click'}).status_code == 409
    assert c.post(A + '/serve', headers=h['viewer'], json={'community_id': communities[0]}).json() is None


def test_edit_requires_new_review_and_stale_revision_is_rejected(qa):
    c, h, _, _, _, _ = qa
    p = campaign(qa)
    d = serve(qa)
    body = ready(qa, d)
    updated = c.put(A + f"/campaigns/{p['id']}", headers=h['owner'], json={**content(qa), 'destination_url': 'https://example.org/new', 'expected_revision': p['revision']})
    assert updated.status_code == 200
    assert updated.json()['status'] == 'draft'
    assert send(qa, d, body).status_code == 409
    assert c.post(A + f"/admin/campaigns/{p['id']}/review", headers=h['reviewer'], json={'decision': 'approve', 'expected_revision': p['revision']}).status_code == 409
    assert c.put(A + f"/campaigns/{p['id']}", headers=h['owner'], json={**content(qa), 'expected_revision': p['revision']}).status_code == 409
    pending = c.post(A + f"/campaigns/{p['id']}/submit", headers=h['owner'], json={'expected_revision': updated.json()['revision']}).json()
    assert c.post(A + f"/admin/campaigns/{p['id']}/review", headers=h['reviewer'], json={'decision': 'approve', 'expected_revision': pending['revision']}).status_code == 200
    assert send(qa, d, body).status_code == 409  # old delivered content stays invalid after reapproval
    assert serve(qa)


def test_company_isolation_and_admin_permissions(qa):
    c, h, _, _, _, _ = qa
    p = campaign(qa)
    d = serve(qa)
    assert c.post(A + '/company', headers=h['outsider'], json={'name': 'Otra empresa'}).status_code == 201
    assert c.get(A + '/campaigns', headers=h['outsider']).json() == []
    for suffix in ('', '/metrics'):
        assert c.get(A + f"/campaigns/{p['id']}" + suffix, headers=h['outsider']).status_code == 404
    assert c.put(A + f"/campaigns/{p['id']}", headers=h['outsider'], json={**content(qa), 'expected_revision': p['revision']}).status_code == 404
    for action in ('submit', 'pause', 'resume'):
        assert c.post(A + f"/campaigns/{p['id']}/{action}", headers=h['outsider'], json={'expected_revision': p['revision']}).status_code == 404
    assert c.get(A + '/admin/reviews', headers=h['owner']).status_code == 403
    assert c.post(A + f"/admin/campaigns/{p['id']}/review", headers=h['owner'], json={'decision': 'approve', 'expected_revision': p['revision']}).status_code == 403
    assert send(qa, d, {'kind': 'click'}, 'outsider').status_code == 404
    assert c.post(A + f'/deliveries/{d}/view-start', headers=h['outsider'], json={'attempt_id': str(uuid4())}).status_code == 404
    assert c.post(A + '/campaigns', headers=h['owner'], json={**content(qa), 'status': 'approved'}).status_code == 422


def test_qa_gates_owner_and_anonymous_excluded(qa, monkeypatch):
    c, h, _, communities, _, _ = qa
    campaign(qa)
    assert c.post(A + '/serve', headers=h['owner'], json={'community_id': communities[0]}).json() is None
    assert c.post(A + '/serve', json={'community_id': communities[0]}).status_code == 401
    d = serve(qa)
    monkeypatch.setattr(settings, 'ads_qa_user_ids', [])
    assert send(qa, d, {'kind': 'click'}).status_code == 403
    monkeypatch.setattr(settings, 'app_env', 'production')
    assert c.get(A + '/availability').json()['enabled'] is False
    assert send(qa, d, {'kind': 'click'}).status_code == 404
    assert c.post(A + '/company', headers=h['owner'], json={'name': 'Blocked'}).status_code == 404


def test_visibility_timing_and_cancel(qa):
    c, h, _, _, clock, _ = qa
    campaign(qa)
    d = serve(qa)
    attempt = str(uuid4())
    body = {'kind': 'impression', 'attempt_id': attempt, 'visible_ms': 1000, 'visible_fraction': .5, 'tab_active': True}
    assert send(qa, d, body).status_code == 409  # fabricated exposure without start
    assert c.post(A + f'/deliveries/{d}/view-start', headers=h['viewer'], json={'attempt_id': attempt}).status_code == 204
    assert send(qa, d, body).status_code == 409  # server clock has not elapsed
    clock[0] += 1.1
    for changes in ({'visible_fraction': .49}, {'visible_ms': 999}, {'tab_active': False}, {'attempt_id': str(uuid4())}):
        assert send(qa, d, {**body, **changes}).status_code == 409
    assert c.post(A + f'/deliveries/{d}/view-cancel', headers=h['viewer'], json={'attempt_id': attempt}).status_code == 204
    assert c.post(A + f'/deliveries/{d}/view-start', headers=h['viewer'], json={'attempt_id': attempt}).status_code == 204
    assert send(qa, d, body).status_code == 409  # cannot replay cancelled attempt
    new_body = ready(qa, d)
    assert c.post(A + f'/deliveries/{d}/view-cancel', headers=h['viewer'], json={'attempt_id': attempt}).status_code == 204
    assert send(qa, d, new_body).status_code == 200  # late cancellation of old attempt is harmless


def test_credit_grant_idempotency_and_permissions(qa):
    c, h, *_ = qa
    company = c.post(A + '/company', headers=h['owner'], json={'name': 'Empresa'}).json()
    url = A + f"/admin/companies/{company['id']}/test-credit"
    body = {'request_id': str(uuid4()), 'credits': 3}
    assert c.post(url, headers=h['owner'], json=body).status_code == 403
    assert c.post(url, headers=h['reviewer'], json=body).json()['balance_credits'] == 3
    assert c.post(url, headers=h['reviewer'], json=body).json()['balance_credits'] == 3
    assert c.post(url, headers=h['reviewer'], json={**body, 'credits': 4}).status_code == 409


def test_db_uniqueness_and_atomic_rollback(qa):
    _, _, factory, _, _, ids = qa
    p = campaign(qa)
    d = serve(qa)
    body = ready(qa, d)
    def fail_commit(db):
        db.flush()
        raise RuntimeError('Injected transaction failure')
    with factory() as db:
        user = db.get(User, ids['viewer'])
        sa_event.listen(db, 'before_commit', fail_commit)
        with pytest.raises(RuntimeError):
            ads.event(db, user, d, __import__('app.schemas.ads', fromlist=['EventInput']).EventInput(**body))
        db.rollback()
    with factory() as db:
        assert db.get(AdsCampaign, p['id']).spent_credits == 0
        assert db.scalar(select(func.count()).select_from(AdsCharge)) == 0
        assert db.scalar(select(func.count()).select_from(AdsEvent)) == 0
    assert send(qa, d, body).status_code == 200
    with factory() as db:
        db.add(AdsCharge(campaign_id=p['id'], user_id=ids['viewer'], delivery_id=d, credits=1, created_at=0))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()


def test_openapi_contracts(qa):
    c, *_ = qa
    schema = c.get('/openapi.json').json()
    operation = schema['paths'][A + '/deliveries/{delivery_id}/events']['post']
    assert operation['security']
    assert {'401', '403', '404', '409', '422', '429'} <= set(operation['responses'])
    assert schema['components']['schemas']['CampaignInput']['additionalProperties'] is False


def test_serving_rotates_between_approved_campaigns(qa):
    _, _, factory, _, _, _ = qa
    first, second = campaign(qa), campaign(qa)
    seen = set()
    for _ in range(30):
        delivery = serve(qa)
        with factory() as db:
            seen.add(db.get(AdsDelivery, delivery).campaign_id)
    assert seen == {first['id'], second['id']}
