from fastapi import APIRouter, Depends, Query, Response
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.api.rate_limits import by_user
from app.models import AdsCampaign, User
from app.schemas import ads as s
from app.services import ads


class Error(BaseModel):
    detail: str


def qa_user(user: User = Depends(get_current_user)):
    ads.require_qa(user)
    return user


def admin_user(user: User = Depends(qa_user)):
    ads.require_admin(user)
    return user


router = APIRouter(prefix="/ads", tags=["KLKCHAN Ads · QA"], responses={
    400: {"model": Error, "description": "Comunidad o fechas inválidas."},
    401: {"model": Error, "description": "Sesión ausente, expirada o revocada."},
    403: {"model": Error, "description": "Fuera de la lista QA, sin permiso global de administrador o autorrevisión."},
    404: {"model": Error, "description": "Ads desactivado, recurso inexistente o perteneciente a otra empresa/cuenta."},
    409: {"model": Error, "description": "Revisión obsoleta, transición inválida, entrega/campaña vencida, visibilidad insuficiente o saldo agotado."},
    422: {"description": "Entrada inválida; no acepta owner, status, saldo ni aprobación desde el cliente."},
    429: {"model": Error, "description": "Límite de solicitudes excedido; consultar Retry-After."},
})


@router.get("/availability", response_model=s.Availability, summary="Consultar disponibilidad del piloto (sin sesión)")
def availability():
    return s.Availability(enabled=ads.enabled())


@router.post("/company", response_model=s.CompanyOut, status_code=201, dependencies=[Depends(by_user("ads-company", 5, 60))],
    description="Cuenta autenticada en la lista QA. Crea una empresa por propietario, con saldo ficticio cero. No puede elegir propietario ni saldo.")
def create_company(data: s.CompanyCreate, user: User = Depends(qa_user), db: Session = Depends(get_db)):
    return ads.create_company(db, user, data)


@router.get("/company", response_model=s.CompanyOut, description="Devuelve exclusivamente la empresa de la cuenta autenticada QA.")
def company(user: User = Depends(qa_user), db: Session = Depends(get_db)):
    return ads.company_for(db, user)


@router.get("/campaigns", response_model=list[s.CampaignOut], description="Campañas propias, nunca las de otras empresas. Máximo 100 por página.")
def campaigns(offset: int = Query(0, ge=0), user: User = Depends(qa_user), db: Session = Depends(get_db)):
    company = ads.company_for(db, user)
    return [ads.present(db, c) for c in db.scalars(select(AdsCampaign).where(AdsCampaign.company_id == company.id).order_by(AdsCampaign.id.desc()).offset(offset).limit(100))]


@router.post("/campaigns", response_model=s.CampaignOut, status_code=201, dependencies=[Depends(by_user("ads-write", 30, 60))],
    description="Propietario QA. Crea borrador; fechas ISO 8601 con zona horaria. Presupuesto en créditos ficticios enteros; tarifa fija 1 por cuenta única. No publica.")
def create_campaign(data: s.CampaignInput, user: User = Depends(qa_user), db: Session = Depends(get_db)):
    return ads.create_campaign(db, user, data)


@router.get("/campaigns/{campaign_id}", response_model=s.CampaignOut, description="Solo propietario QA; campañas ajenas responden 404.")
def campaign(campaign_id: int, user: User = Depends(qa_user), db: Session = Depends(get_db)):
    return ads.present(db, ads.campaign_for(db, user, campaign_id)[0])


@router.put("/campaigns/{campaign_id}", response_model=s.CampaignOut, dependencies=[Depends(by_user("ads-write", 30, 60))],
    description="Solo propietario. Reemplaza contenido, enlace, segmentación, fechas y presupuesto. Toda edición vuelve a draft, incrementa revision e invalida la aprobación y entregas anteriores. expected_revision evita sobrescribir una edición/revisión concurrente.")
def edit_campaign(campaign_id: int, data: s.CampaignEdit, user: User = Depends(qa_user), db: Session = Depends(get_db)):
    return ads.edit_campaign(db, user, campaign_id, data)


@router.post("/campaigns/{campaign_id}/submit", response_model=s.CampaignOut, description="Propietario QA: draft/rejected → pending. No publica. Requiere revisión actual.")
def submit(campaign_id: int, data: s.Revision, user: User = Depends(qa_user), db: Session = Depends(get_db)):
    return ads.transition(db, user, campaign_id, data.expected_revision, "submit")


@router.post("/campaigns/{campaign_id}/pause", response_model=s.CampaignOut, description="Propietario QA: approved → paused. Detiene entregas y eventos nuevos.")
def pause(campaign_id: int, data: s.Revision, user: User = Depends(qa_user), db: Session = Depends(get_db)):
    return ads.transition(db, user, campaign_id, data.expected_revision, "pause")


@router.post("/campaigns/{campaign_id}/resume", response_model=s.CampaignOut, description="Propietario QA: paused → approved, solo contenido previamente aprobado y no vencido. Una edición requiere otra revisión.")
def resume(campaign_id: int, data: s.Revision, user: User = Depends(qa_user), db: Session = Depends(get_db)):
    return ads.transition(db, user, campaign_id, data.expected_revision, "resume")


@router.get("/campaigns/{campaign_id}/metrics", response_model=s.Metrics,
    description="Solo propietario QA. Impresiones válidas, cuentas únicas, clics y consumo agregados. Nunca devuelve identificadores de espectadores. Descargar el feed o abrir una vista previa no crea eventos.")
def metrics(campaign_id: int, user: User = Depends(qa_user), db: Session = Depends(get_db)):
    return ads.metrics(db, user, campaign_id)


@router.get("/admin/reviews", response_model=list[s.CampaignOut], description="Solo User.is_admin y cuenta QA. Cola de revisión; un administrador de comunidad no tiene este permiso.")
def reviews(offset: int = Query(0, ge=0), user: User = Depends(admin_user), db: Session = Depends(get_db)):
    return [ads.present(db, c) for c in db.scalars(select(AdsCampaign).where(AdsCampaign.status == "pending").order_by(AdsCampaign.id).offset(offset).limit(100))]


@router.post("/admin/campaigns/{campaign_id}/review", response_model=s.CampaignOut,
    description="Solo administrador global QA, distinto del propietario. Aprueba o rechaza exactamente la expected_revision pendiente. Una campaña aprobada solo se sirve en QA a cuentas de la lista.")
def review(campaign_id: int, data: s.Review, user: User = Depends(admin_user), db: Session = Depends(get_db)):
    return ads.transition(db, user, campaign_id, data.expected_revision, data.decision, data.note)


@router.post("/admin/companies/{company_id}/test-credit", response_model=s.CompanyOut,
    description="Solo administrador global QA. Recarga ficticia idempotente por empresa/request_id UUID. Repetir clave con otro importe da 409. No existen pagos ni saldo real.")
def grant(company_id: int, data: s.Grant, user: User = Depends(admin_user), db: Session = Depends(get_db)):
    return ads.grant(db, user, company_id, data)


@router.post("/serve", response_model=s.DeliveryOut | None, dependencies=[Depends(by_user("ads-serve", 60, 60))],
    description="Cuenta QA autenticada, nunca anónimos ni propietario. Devuelve una entrega aleatoria ligada a cuenta/comunidad/revisión y válida 15 minutos, o null. NO registra impresión ni cargo.")
def serve(data: s.Serve, response: Response, user: User = Depends(qa_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    return ads.serve(db, user, data.community_id)


@router.post("/deliveries/{delivery_id}/view-start", status_code=204, dependencies=[Depends(by_user("ads-view", 120, 60))],
    description="Solo cuenta destinataria QA. Inicia un intento UUID al alcanzar 50% visible con pestaña activa. El servidor inicia su propio reloj; repetir el mismo intento no reinicia el reloj.")
def start_view(delivery_id: str, data: s.ViewAttempt, user: User = Depends(qa_user), db: Session = Depends(get_db)):
    ads.view(db, user, delivery_id, data.attempt_id)


@router.post("/deliveries/{delivery_id}/view-cancel", status_code=204,
    description="Cancela el intento al ocultar pestaña o bajar de 50%. No afecta un intento posterior con otro UUID. Un intento cancelado no se reutiliza.")
def cancel_view(delivery_id: str, data: s.ViewAttempt, user: User = Depends(qa_user), db: Session = Depends(get_db)):
    ads.view(db, user, delivery_id, data.attempt_id, cancel=True)


@router.post("/deliveries/{delivery_id}/events", response_model=s.EventOut, dependencies=[Depends(by_user("ads-events", 120, 60))],
    description="Solo destinatario QA. impression exige intento vigente, ≥1000ms tanto en cliente como servidor, fracción ≥0.5 y pestaña activa. click se registra por separado sin cargo. Duplicados delivery/kind devuelven processed=false. Restricción DB campaign/account garantiza un solo cargo incluso entre comunidades y dispositivos; evento, cargo y consumo son atómicos. Nunca supera saldo/presupuesto. El navegador mide visibilidad; estos datos no constituyen una prueba antifraude criptográfica.")
def event(delivery_id: str, data: s.EventInput, user: User = Depends(qa_user), db: Session = Depends(get_db)):
    return ads.event(db, user, delivery_id, data)
