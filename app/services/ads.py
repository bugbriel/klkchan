"""Persistent QA ad lifecycle and accounting; one transaction per mutation.

Lock order is always company -> campaign -> delivery. A no-op UPDATE obtains
a row lock on PostgreSQL and a writer lock on SQLite. All balances, events and
the unique campaign/account charge commit together (no process-local locks).
"""
import secrets
from datetime import datetime, timezone

from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError

from app.core.clock import utcnow
from app.core.config import settings
from app.core.errors import BadRequest, Conflict, Forbidden, NotFound
from app.models import AdsCampaign, AdsCharge, AdsCompany, AdsCreditGrant, AdsDelivery, AdsEvent, AdsTarget, Community


def enabled():
    return settings.app_env == "qa" and settings.ads_qa_enabled


def require_qa(user):
    if not enabled():
        raise NotFound("Ads solo está disponible en QA")
    if user.id not in settings.ads_qa_user_ids:
        raise Forbidden("Cuenta fuera del piloto QA")


def require_admin(user):
    require_qa(user)
    if not user.is_admin:
        raise Forbidden("Se requiere un administrador global autorizado")


def now():
    return utcnow().timestamp()


def company_for(db, user):
    company = db.scalar(select(AdsCompany).where(AdsCompany.owner_id == user.id))
    if not company:
        raise NotFound("Crea primero tu perfil de empresa")
    return company


def lock_company(db, company_id):
    found = db.execute(update(AdsCompany).where(AdsCompany.id == company_id)
        .values(balance_credits=AdsCompany.balance_credits)).rowcount
    if not found:
        raise NotFound("Empresa no encontrada")
    return db.get(AdsCompany, company_id, populate_existing=True)


def campaign_for(db, user, campaign_id, *, admin=False, lock=False):
    company_id = db.scalar(select(AdsCampaign.company_id).where(AdsCampaign.id == campaign_id))
    company = db.get(AdsCompany, company_id) if company_id else None
    if not company or (not admin and company.owner_id != user.id):
        raise NotFound("Campaña no encontrada")
    if lock:
        company = lock_company(db, company_id)
    return db.get(AdsCampaign, campaign_id, populate_existing=True), company


def present(db, campaign):
    company = db.get(AdsCompany, campaign.company_id)
    return dict(id=campaign.id, company_id=company.id, company=company.name,
        title=campaign.title, image_url=campaign.image_url, destination_url=campaign.destination_url,
        starts_at=datetime.fromtimestamp(campaign.starts_at, timezone.utc),
        ends_at=datetime.fromtimestamp(campaign.ends_at, timezone.utc),
        community_ids=list(db.scalars(select(AdsTarget.community_id).where(AdsTarget.campaign_id == campaign.id).order_by(AdsTarget.community_id))),
        status=campaign.status, revision=campaign.revision, review_note=campaign.review_note,
        budget_credits=campaign.budget_credits, spent_credits=campaign.spent_credits)


def create_company(db, user, data):
    db.add(AdsCompany(owner_id=user.id, name=data.name))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise Conflict("La cuenta ya tiene una empresa")
    return company_for(db, user)


def apply_content(db, campaign, data):
    if db.scalar(select(func.count()).select_from(Community).where(Community.id.in_(data.community_ids))) != len(data.community_ids):
        raise BadRequest("Una comunidad no existe")
    if data.budget_credits < (campaign.spent_credits or 0):
        raise Conflict("El presupuesto no puede ser menor que el consumo")
    if data.ends_at.timestamp() <= now():
        raise BadRequest("La campaña ya habría vencido")
    for key in ("title", "image_url", "destination_url", "budget_credits"):
        setattr(campaign, key, getattr(data, key))
    campaign.starts_at = data.starts_at.timestamp()
    campaign.ends_at = data.ends_at.timestamp()
    db.add(campaign)
    db.flush()
    db.execute(delete(AdsTarget).where(AdsTarget.campaign_id == campaign.id))
    db.add_all([AdsTarget(campaign_id=campaign.id, community_id=i) for i in data.community_ids])


def create_campaign(db, user, data):
    company = lock_company(db, company_for(db, user).id)
    campaign = AdsCampaign(company_id=company.id, spent_credits=0, revision=1, status="draft")
    apply_content(db, campaign, data)
    db.commit()
    return present(db, campaign)


def check_revision(campaign, expected):
    if campaign.revision != expected:
        raise Conflict("La campaña cambió; recarga antes de continuar")


def edit_campaign(db, user, campaign_id, data):
    campaign, _ = campaign_for(db, user, campaign_id, lock=True)
    check_revision(campaign, data.expected_revision)
    # Every edit invalidates approval, including URL/image/targeting/dates/budget.
    campaign.status = "draft"
    campaign.revision += 1
    campaign.reviewed_by = None
    campaign.review_note = None
    apply_content(db, campaign, data)
    db.commit()
    return present(db, campaign)


def transition(db, user, campaign_id, expected, action, note=""):
    admin = action in ("approve", "reject")
    if admin:
        require_admin(user)
    campaign, company = campaign_for(db, user, campaign_id, admin=admin, lock=True)
    check_revision(campaign, expected)
    allowed = {"submit": ("draft", "rejected"), "approve": ("pending",), "reject": ("pending",), "pause": ("approved",), "resume": ("paused",)}
    if campaign.status not in allowed[action]:
        raise Conflict("Transición de estado no permitida")
    if action in ("submit", "approve", "resume") and campaign.ends_at <= now():
        raise Conflict("Campaña vencida")
    if action == "approve" and company.owner_id == user.id:
        raise Forbidden("Otro administrador debe revisar tu campaña")
    campaign.status = {"submit": "pending", "approve": "approved", "reject": "rejected", "pause": "paused", "resume": "approved"}[action]
    campaign.revision += 1
    if admin:
        campaign.reviewed_by = user.id
        campaign.review_note = note
        from app.services import audit

        audit.record(db, user, f"ads.{action}", "campaign", campaign.id, f"Campaña #{campaign.id}", note or "")
    db.commit()
    return present(db, campaign)


def grant(db, admin, company_id, data):
    require_admin(admin)
    company = lock_company(db, company_id)
    key = (company_id, str(data.request_id))
    previous = db.get(AdsCreditGrant, key)
    if previous:
        if previous.credits != data.credits:
            raise Conflict("La clave de recarga ya se usó con otro importe")
    else:
        db.add(AdsCreditGrant(company_id=company_id, request_id=str(data.request_id), credits=data.credits, admin_id=admin.id))
        company.balance_credits += data.credits
        from app.services import audit

        audit.record(db, admin, "ads.credit", "company", company_id, f"Empresa #{company_id}", f"+{data.credits} crédito{'' if data.credits == 1 else 's'} de prueba")
    db.commit()
    return company


def active(campaign, revision=None):
    timestamp = now()
    if campaign.status != "approved" or not campaign.starts_at <= timestamp < campaign.ends_at:
        raise Conflict("Campaña inactiva, pausada o vencida")
    if revision is not None and campaign.revision != revision:
        raise Conflict("El anuncio servido pertenece a otra revisión")


def serve(db, user, community_id):
    if not db.get(Community, community_id):
        raise NotFound("Comunidad no encontrada")
    timestamp = now()
    campaign_id = db.scalar(select(AdsCampaign.id).join(AdsTarget).join(AdsCompany)
        .where(AdsTarget.community_id == community_id, AdsCompany.owner_id != user.id,
            AdsCompany.balance_credits > 0, AdsCampaign.status == "approved",
            AdsCampaign.starts_at <= timestamp, AdsCampaign.ends_at > timestamp,
            AdsCampaign.spent_credits < AdsCampaign.budget_credits).order_by(func.random()).limit(1))
    if campaign_id is None:
        return None
    campaign, company = campaign_for(db, user, campaign_id, admin=True, lock=True)
    active(campaign)
    if company.balance_credits < 1 or campaign.spent_credits >= campaign.budget_credits:
        db.rollback()
        return None
    delivery = AdsDelivery(id=secrets.token_hex(32), campaign_id=campaign.id, user_id=user.id,
        community_id=community_id, revision=campaign.revision, served_at=now(), expires_at=now() + 900)
    db.add(delivery)
    db.commit()
    return dict(delivery_id=delivery.id, company=company.name, title=campaign.title,
        image_url=campaign.image_url, destination_url=campaign.destination_url,
        expires_at=datetime.fromtimestamp(delivery.expires_at, timezone.utc))


def delivery_for(db, user, delivery_id):
    delivery = db.get(AdsDelivery, delivery_id)
    if not delivery or delivery.user_id != user.id:
        raise NotFound("Anuncio servido no encontrado para esta cuenta")
    campaign, company = campaign_for(db, user, delivery.campaign_id, admin=True, lock=True)
    delivery = db.get(AdsDelivery, delivery_id, populate_existing=True)
    if company.owner_id == user.id:
        raise Forbidden("El anunciante no puede generar alcance facturable")
    return delivery, campaign, company


def validate_delivery(delivery, campaign):
    active(campaign, delivery.revision)
    if delivery.expires_at <= now():
        raise Conflict("Entrega vencida; solicita otro anuncio")


def view(db, user, delivery_id, attempt, cancel=False):
    delivery, campaign, _ = delivery_for(db, user, delivery_id)
    validate_delivery(delivery, campaign)
    attempt = str(attempt)
    if cancel:
        if delivery.view_attempt == attempt:
            delivery.view_started_at = None
    elif delivery.view_attempt != attempt:
        delivery.view_attempt = attempt
        delivery.view_started_at = now()
    # Replaying a cancelled attempt never restarts its timer.
    db.commit()


def event(db, user, delivery_id, data):
    delivery, campaign, company = delivery_for(db, user, delivery_id)
    existing = db.scalar(select(AdsEvent.id).where(AdsEvent.delivery_id == delivery_id, AdsEvent.kind == data.kind))
    if existing:
        db.commit()
        return dict(processed=False, charged_credits=0)
    validate_delivery(delivery, campaign)
    charged = 0
    if data.kind == "impression":
        if (not data.tab_active or data.visible_fraction < .5 or data.visible_ms < 1000
            or delivery.view_started_at is None or now() - delivery.view_started_at < 1
            or delivery.view_attempt != str(data.attempt_id)):
            raise Conflict("Se requiere 50% visible durante 1 segundo continuo con pestaña activa")
        if not db.get(AdsCharge, (campaign.id, user.id)):
            if campaign.spent_credits >= campaign.budget_credits or company.balance_credits < 1:
                raise Conflict("Presupuesto o saldo QA agotado")
            # Constraints are a second line of defense in addition to the wallet lock.
            db.add(AdsCharge(campaign_id=campaign.id, user_id=user.id, delivery_id=delivery_id, credits=1, created_at=now()))
            campaign.spent_credits += 1
            company.balance_credits -= 1
            charged = 1
    db.add(AdsEvent(delivery_id=delivery_id, campaign_id=campaign.id, user_id=user.id, kind=data.kind, created_at=now()))
    db.commit()
    return dict(processed=True, charged_credits=charged)


def metrics(db, user, campaign_id):
    campaign, _ = campaign_for(db, user, campaign_id)
    def count(kind):
        return db.scalar(select(func.count()).select_from(AdsEvent).where(AdsEvent.campaign_id == campaign_id, AdsEvent.kind == kind))
    return dict(impressions=count("impression"), clicks=count("click"),
        unique_accounts=db.scalar(select(func.count(func.distinct(AdsEvent.user_id))).where(AdsEvent.campaign_id == campaign_id, AdsEvent.kind == "impression")),
        charged_accounts=db.scalar(select(func.count()).select_from(AdsCharge).where(AdsCharge.campaign_id == campaign_id)),
        spent_credits=campaign.spent_credits, budget_credits=campaign.budget_credits)
