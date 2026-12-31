"""Entrada con Google o Facebook (código de autorización).

No se une una cuenta existente solo porque coincida el correo: el registro normal no verifica
correos, así que alguien podría registrar antes el de otra persona y quedarse con su cuenta.
Quien ya tiene cuenta entra con su contraseña y conecta el proveedor desde Ajustes.
"""
import base64
import hashlib
import hmac
import re
import secrets
from dataclasses import dataclass
from datetime import timedelta
from urllib.parse import urlencode

import httpx
import jwt
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.clock import utcnow
from app.core.config import settings
from app.core.errors import BadRequest, Conflict, Forbidden
from app.core.security import ALGORITHM, NO_PASSWORD
from app.models import OAuthIdentity, User
from app.services import accounts, site_settings

PROVIDERS = ("google", "facebook")
# Los mismos destinos internos que acepta la web (lib/auth-return).
NEXT_RE = re.compile(r"/ads|/post/[1-9][0-9]*|/settings/(account|profile|preferences)")


@dataclass
class Identity:
    subject: str
    email: str | None
    email_verified: bool


def credentials(provider: str) -> tuple[str, str]:
    if provider == "google":
        return settings.google_client_id, settings.google_client_secret
    if provider == "facebook":
        return settings.facebook_app_id, settings.facebook_app_secret
    return "", ""


def enabled(provider: str) -> bool:
    return all(credentials(provider))


def safe_next(value: str | None) -> str:
    return value if value and NEXT_RE.fullmatch(value) else ""


def challenge(verifier: str) -> str:
    return base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()


def authorize_url(provider: str, redirect_uri: str, state: str, verifier: str) -> str:
    query = {"client_id": credentials(provider)[0], "redirect_uri": redirect_uri, "response_type": "code", "state": state}
    if provider == "google":
        query |= {"scope": "openid email profile", "code_challenge": challenge(verifier),
                  "code_challenge_method": "S256", "prompt": "select_account"}
        return "https://accounts.google.com/o/oauth2/v2/auth?" + urlencode(query)
    query |= {"scope": "public_profile,email"}
    return "https://www.facebook.com/dialog/oauth?" + urlencode(query)


def fetch_identity(provider: str, code: str, redirect_uri: str, verifier: str) -> Identity:
    """Cambia el código por los datos de la persona, hablando directamente con el proveedor."""
    client_id, client_secret = credentials(provider)
    with httpx.Client(timeout=10) as http:
        data = {"client_id": client_id, "client_secret": client_secret, "redirect_uri": redirect_uri, "code": code}
        if provider == "google":
            token = http.post("https://oauth2.googleapis.com/token",
                              data=data | {"grant_type": "authorization_code", "code_verifier": verifier})
        else:
            token = http.get("https://graph.facebook.com/oauth/access_token", params=data)
        token.raise_for_status()
        access = token.json()["access_token"]
        if provider == "google":
            me = http.get("https://openidconnect.googleapis.com/v1/userinfo",
                          headers={"Authorization": f"Bearer {access}"})
            me.raise_for_status()
            info = me.json()
            return Identity(str(info["sub"]), info.get("email"), info.get("email_verified") in (True, "true"))
        proof = hmac.new(client_secret.encode(), access.encode(), hashlib.sha256).hexdigest()
        me = http.get("https://graph.facebook.com/me",
                      params={"fields": "id,email", "access_token": access, "appsecret_proof": proof})
        me.raise_for_status()
        info = me.json()
        # Facebook no dice si el correo está verificado: se trata como sin verificar.
        return Identity(str(info["id"]), info.get("email"), False)


def seal(purpose: str, minutes: int, data: dict) -> str:
    """Cookie firmada de corta vida. No lleva «sub», así nunca vale como sesión."""
    return jwt.encode(data | {"purpose": purpose, "exp": utcnow() + timedelta(minutes=minutes)},
                      settings.secret_key, ALGORITHM)


def unseal(purpose: str, token: str | None) -> dict | None:
    try:
        data = jwt.decode(token or "", settings.secret_key, algorithms=[ALGORITHM], options={"require": ["exp"]})
    except jwt.PyJWTError:
        return None
    return data if data.get("purpose") == purpose else None


def linked_user(db: Session, provider: str, subject: str) -> User | None:
    return db.scalar(select(User).join(OAuthIdentity, OAuthIdentity.user_id == User.id)
                     .where(OAuthIdentity.provider == provider, OAuthIdentity.subject == subject))


def email_taken(db: Session, email: str) -> bool:
    return db.scalar(select(User.id).where(func.lower(User.email) == email.lower())) is not None


def providers_of(db: Session, user: User) -> list[str]:
    return list(db.scalars(select(OAuthIdentity.provider).where(OAuthIdentity.user_id == user.id)
                           .order_by(OAuthIdentity.provider)))


def link(db: Session, user: User, provider: str, subject: str) -> bool:
    owner = linked_user(db, provider, subject)
    if owner:
        return owner.id == user.id
    db.add(OAuthIdentity(provider=provider, subject=subject, user_id=user.id))
    try:
        db.commit()
    except IntegrityError:  # ya tenía otra cuenta de este proveedor
        db.rollback()
        return False
    return True


def unlink(db: Session, user: User, provider: str) -> None:
    rows = list(db.scalars(select(OAuthIdentity).where(OAuthIdentity.user_id == user.id)))
    row = next((r for r in rows if r.provider == provider), None)
    if not row:
        return
    if user.password_hash == NO_PASSWORD and len(rows) == 1:
        raise BadRequest("No puedes desconectar tu única forma de entrar")
    db.delete(row)
    db.commit()


def create_user(db: Session, pending: dict, username: str, email: str) -> User:
    if not site_settings.get(db).registrations_open:
        raise Forbidden("El registro está cerrado por ahora")
    email = email.lower()
    exists = db.scalar(select(User.id).where(or_(func.lower(User.username) == username.lower(), func.lower(User.email) == email)))
    if exists is not None or accounts.was_used(db, username) or linked_user(db, pending["provider"], pending["subject"]):
        raise Conflict("Usuario o correo ya registrado")
    user = User(username=username, email=email, password_hash=NO_PASSWORD)
    db.add(user)
    try:
        db.flush()
        db.add(OAuthIdentity(provider=pending["provider"], subject=pending["subject"], user_id=user.id))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise Conflict("Usuario o correo ya registrado") from None
    return user


def new_state() -> tuple[str, str]:
    return secrets.token_urlsafe(24), secrets.token_urlsafe(48)
