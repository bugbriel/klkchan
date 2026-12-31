"""Rutas de entrada con Google y Facebook."""
import logging
import secrets

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_db
from app.api.rate_limits import by_ip
from app.core.config import settings
from app.core.errors import BadRequest
from app.core.security import create_access_token
from app.models import AuthSession, User
from app.schemas.user import USERNAME_RE
from app.services import oauth, sessions

router = APIRouter(prefix="/auth", tags=["auth"])

STATE_COOKIE = "klk_oauth"  # ida y vuelta al proveedor
SIGNUP_COOKIE = "klk_signup"  # falta elegir nombre de usuario


def _set(response: Response, name: str, value: str, minutes: int) -> None:
    response.set_cookie(name, value, httponly=True, secure=settings.auth_cookie_secure,
                        samesite="lax", path=sessions.COOKIE_PATH, max_age=minutes * 60)


def _clear(response: Response, name: str) -> None:
    response.delete_cookie(name, path=sessions.COOKIE_PATH, secure=settings.auth_cookie_secure,
                           httponly=True, samesite="lax")


def _web(path: str) -> RedirectResponse:
    response = RedirectResponse(settings.frontend_url.rstrip("/") + path, status_code=303)
    response.headers["Cache-Control"] = "no-store"
    _clear(response, STATE_COOKIE)
    return response


def _redirect_uri(request: Request, provider: str) -> str:
    # Nunca a partir de la cabecera Host en producción: la dirección es la configurada.
    base = settings.oauth_redirect_base or (settings.frontend_url if settings.serverless else str(request.base_url))
    return f"{base.rstrip('/')}/api/v1/auth/oauth/{provider}/callback"


def _session_user(db: Session, request: Request) -> User | None:
    raw = request.cookies.get(sessions.COOKIE)
    if not raw:
        return None
    session = db.scalar(select(AuthSession).where(AuthSession.token_hash == sessions.digest(raw),
                                                  AuthSession.expires_at > sessions.now()))
    user = db.get(User, session.user_id) if session else None
    return user if user and user.suspended_at is None else None


def _require(provider: str) -> None:
    if provider not in oauth.PROVIDERS or not oauth.enabled(provider):
        raise HTTPException(404, "Esa forma de entrar no está disponible")


@router.get("/providers")
def providers():
    return {name: oauth.enabled(name) for name in oauth.PROVIDERS}


@router.get("/oauth/{provider}/start", dependencies=[Depends(by_ip("oauth", 20, 600))])
def start(provider: str, request: Request, next: str = "", link: bool = False, db: Session = Depends(get_db)):
    _require(provider)
    user_id = None
    if link:
        user = _session_user(db, request)
        if not user:
            return _web("/login?next=/settings/account")
        user_id = user.id
    state, verifier = oauth.new_state()
    response = RedirectResponse(oauth.authorize_url(provider, _redirect_uri(request, provider), state, verifier), status_code=303)
    response.headers["Cache-Control"] = "no-store"
    _set(response, STATE_COOKIE, oauth.seal("oauth", 10, {
        "provider": provider, "state": state, "verifier": verifier, "next": oauth.safe_next(next), "link": user_id}), 10)
    return response


@router.get("/oauth/{provider}/callback", dependencies=[Depends(by_ip("oauth-callback", 20, 600))])
def callback(provider: str, request: Request, code: str = "", state: str = "", error: str = "", db: Session = Depends(get_db)):
    _require(provider)
    saved = oauth.unseal("oauth", request.cookies.get(STATE_COOKIE))
    if not saved or saved["provider"] != provider or not secrets.compare_digest(saved["state"].encode(), state.encode()):
        return _web("/login?error=state")
    linking = saved.get("link")
    back = "/settings/account" if linking else "/login"
    if error or not code:
        return _web(f"{back}?error=cancelled")
    try:
        identity = oauth.fetch_identity(provider, code, _redirect_uri(request, provider), saved["verifier"])
    except (httpx.HTTPError, KeyError, ValueError):
        logging.getLogger(__name__).warning("OAuth exchange with %s failed", provider)
        return _web(f"{back}?error=provider")

    if linking:
        user = _session_user(db, request)
        if not user or user.id != linking:
            return _web("/login?next=/settings/account")
        ok = oauth.link(db, user, provider, identity.subject)
        return _web(f"/settings/account?linked={provider}" if ok else "/settings/account?error=linked_other")

    user = oauth.linked_user(db, provider, identity.subject)
    if user:
        if user.suspended_at is not None:
            return _web("/login?error=suspended")
        _, raw = sessions.create(db, user)
        response = _web("/auth/done" + (f"?next={saved['next']}" if saved["next"] else ""))
        sessions.cookie(response, raw)
        return response
    if identity.email and oauth.email_taken(db, identity.email):
        return _web("/login?error=exists")
    response = _web("/register/complete")
    _set(response, SIGNUP_COOKIE, oauth.seal("signup", 15, {
        "provider": provider, "subject": identity.subject, "next": saved["next"],
        "email": identity.email if identity.email_verified else None,
        "suggested": identity.email}), 15)
    return response


def _pending(request: Request) -> dict:
    data = oauth.unseal("signup", request.cookies.get(SIGNUP_COOKIE))
    if not data:
        raise BadRequest("Tu registro con Google o Facebook caducó. Vuelve a empezar.")
    return data


@router.get("/oauth/pending")
def pending(request: Request, response: Response):
    data = _pending(request)
    response.headers["Cache-Control"] = "no-store"
    return {"provider": data["provider"], "email": data["email"] or data["suggested"] or "",
            "email_locked": bool(data["email"]), "next": data["next"]}


class CompleteSignup(BaseModel):
    username: str = Field(pattern=USERNAME_RE)
    email: EmailStr | None = None


@router.post("/oauth/complete", response_model=s.Token, status_code=201,
             dependencies=[Depends(by_ip("register", 5, 3600))])
def complete(data: CompleteSignup, request: Request, response: Response, db: Session = Depends(get_db)):
    sessions.cookie_guard(request)
    saved = _pending(request)
    email = saved["email"] or data.email  # el verificado por Google no se puede cambiar
    if not email:
        raise BadRequest("Escribe tu correo")
    user = oauth.create_user(db, saved, data.username, str(email))
    session, raw = sessions.create(db, user)
    _clear(response, SIGNUP_COOKIE)
    sessions.cookie(response, raw)
    return s.Token(access_token=create_access_token(user.id, session.id))
