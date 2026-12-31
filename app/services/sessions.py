import hashlib
import secrets

from fastapi import HTTPException
from sqlalchemy import delete, update

from app.core.clock import utcnow
from app.core.config import settings
from app.models import AuthSession, PasswordReset, User

COOKIE = "klk_refresh"
COOKIE_PATH = "/api/v1/auth"


def now():
    return utcnow().timestamp()


def digest(raw):
    return hashlib.sha256(raw.encode()).hexdigest()


def _same_origin(request, origin):
    """La propia web con cualquiera de sus nombres (klkchan.com, www, vercel.app).

    Un navegador no deja que otra página cambie Host, y añadir X-Forwarded-Host exige un
    preflight que CORS rechaza.
    """
    names = [request.headers.get("host")]
    if settings.trust_proxy:
        names.append(request.headers.get("x-forwarded-host"))
    return origin in {f"https://{name}" for name in names if name}


def check_origin(request):
    origin = request.headers.get("origin")
    if origin and origin not in settings.cors_origins and not _same_origin(request, origin):
        raise HTTPException(403, "Origen no permitido")
    if request.headers.get("sec-fetch-site") == "cross-site" and not origin:
        raise HTTPException(403, "Origen requerido")


def cookie_guard(request):
    check_origin(request)
    # Cross-origin forms cannot set this header; CORS restricts preflights.
    if request.headers.get("x-klk-csrf") != "1":
        raise HTTPException(403, "Falta protección CSRF")


def cookie(response, raw):
    response.set_cookie(COOKIE, raw, httponly=True, secure=settings.auth_cookie_secure,
        samesite="lax", path=COOKIE_PATH, max_age=settings.refresh_token_days * 86400)
    response.headers["Cache-Control"] = "no-store"


def clear_cookie(response):
    response.delete_cookie(COOKIE, path=COOKIE_PATH, secure=settings.auth_cookie_secure,
        httponly=True, samesite="lax")


def create(db, user):
    # Serialize with password changes; never issue a session for a stale password.
    locked = db.execute(update(User).where(User.id == user.id, User.password_hash == user.password_hash)
        .values(password_hash=user.password_hash))
    if locked.rowcount != 1:
        raise HTTPException(401, "Credenciales incorrectas")
    raw = secrets.token_urlsafe(48)
    session = AuthSession(id=secrets.token_hex(32), user_id=user.id,
        token_hash=digest(raw), expires_at=now() + settings.refresh_token_days * 86400)
    db.add(session)
    db.commit()
    return session, raw


def revoke_all(db, user_id):
    db.execute(delete(AuthSession).where(AuthSession.user_id == user_id))
    db.execute(delete(PasswordReset).where(PasswordReset.user_id == user_id))
