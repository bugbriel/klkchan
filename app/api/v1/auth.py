import secrets
import smtplib
import logging

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_current_user, get_db
from app.api.rate_limits import by_ip
from app.core.config import settings
from app.core.security import access_payload, create_access_token, hash_password, verify_password
from app.models import AuthSession, PasswordReset, User
from app.services import mail, presenters, sessions, users

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/register",
    response_model=s.UserMe,
    status_code=201,
    dependencies=[Depends(by_ip("register", 5, 3600))],
)
def register(data: s.UserCreate, db: Session = Depends(get_db)):
    return presenters.user_me(db, users.register(db, data))


@router.post(
    "/token", response_model=s.Token, dependencies=[Depends(by_ip("login", 10, 60))]
)
def login(request: Request, response: Response, form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    sessions.check_origin(request)
    user = users.authenticate(db, form.username, form.password)
    session, raw = sessions.create(db, user)
    sessions.cookie(response, raw)
    return s.Token(access_token=create_access_token(user.id, session.id))


@router.post("/refresh", response_model=s.Token, dependencies=[Depends(by_ip("refresh", 30, 60))])
def refresh(request: Request, response: Response, db: Session = Depends(get_db)):
    sessions.cookie_guard(request)
    raw = secrets.token_urlsafe(48)
    session = db.execute(update(AuthSession).where(
        AuthSession.token_hash == sessions.digest(request.cookies.get(sessions.COOKIE, "")),
        AuthSession.expires_at > sessions.now()
    ).values(token_hash=sessions.digest(raw)).returning(AuthSession.id, AuthSession.user_id)).first()
    if not session:
        raise HTTPException(401, "Sesión expirada o revocada")
    db.commit()
    sessions.cookie(response, raw)
    return s.Token(access_token=create_access_token(session.user_id, session.id))


@router.post("/logout", status_code=204, dependencies=[Depends(by_ip("logout", 30, 60))])
def logout(request: Request, response: Response, db: Session = Depends(get_db), authorization: str | None = Header(default=None)):
    sessions.cookie_guard(request)
    raw = request.cookies.get(sessions.COOKIE)
    header = authorization or ""
    scheme, _, credential = header.partition(" ")
    payload = access_payload(credential) if scheme.lower() == "bearer" and credential else None
    sid = payload.get("sid") if payload else None
    subject = payload.get("sub") if payload else None
    cookie_session = db.scalar(select(AuthSession).where(AuthSession.token_hash == sessions.digest(raw))) if raw else None
    if sid and subject and str(subject).isdigit():
        if cookie_session and (cookie_session.id != sid or str(cookie_session.user_id) != str(subject)):
            raise HTTPException(409, "No se pudo confirmar la sesión que debe revocarse")
        db.execute(delete(AuthSession).where(AuthSession.id == sid, AuthSession.user_id == int(subject)))
    elif header:
        raise HTTPException(409, "No se pudo confirmar la sesión que debe revocarse")
    elif cookie_session:
        deleted = db.execute(delete(AuthSession).where(AuthSession.id == cookie_session.id, AuthSession.token_hash == sessions.digest(raw)))
        if deleted.rowcount != 1:
            db.rollback()
            raise HTTPException(409, "No se pudo confirmar la sesión que debe revocarse")
    elif raw:
        raise HTTPException(409, "No se pudo confirmar la sesión que debe revocarse")
    db.commit()
    sessions.clear_cookie(response)


class ChangePassword(BaseModel):
    old_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class ForgotPassword(BaseModel):
    email: EmailStr


class ResetPassword(BaseModel):
    token: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)


@router.patch("/change-password", status_code=204, dependencies=[Depends(by_ip("change-password", 5, 60))])
def change_password(data: ChangePassword, response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(data.old_password, user.password_hash):
        raise HTTPException(400, "Contraseña actual incorrecta")
    changed = db.execute(update(User).where(User.id == user.id, User.password_hash == user.password_hash)
        .values(password_hash=hash_password(data.new_password)))
    if changed.rowcount != 1:
        raise HTTPException(400, "La contraseña cambió; inicia sesión de nuevo")
    sessions.revoke_all(db, user.id)
    db.commit()
    sessions.clear_cookie(response)


PUBLIC_RECOVERY = {"message": "Si la cuenta existe, recibirás un enlace para restablecer la contraseña."}


NO_MAIL = {"message": "La recuperación por correo todavía no está disponible."}


@router.post("/forgot-password", status_code=202, dependencies=[Depends(by_ip("forgot-password", 5, 60))])
def forgot_password(data: ForgotPassword, db: Session = Depends(get_db)):
    # En producción sin servidor de correo el enlace nunca llegaría: se dice claro.
    if settings.app_env == "production" and settings.smtp_host == "localhost":
        return NO_MAIL
    user = db.scalar(select(User).where(func.lower(User.email) == str(data.email).lower()))
    if user:
        raw = "reset_" + secrets.token_urlsafe(48)
        db.add(PasswordReset(token_hash=sessions.digest(raw), user_id=user.id,
            expires_at=sessions.now() + settings.reset_token_minutes * 60))
        db.commit()
        try:
            # Fragment avoids exposing the secret in HTTP access logs or Referer.
            mail.send_password_reset(user.email, settings.frontend_url.rstrip("/") + "/reset-password#token=" + raw)
        except (OSError, smtplib.SMTPException):
            logging.getLogger(__name__).warning("Password recovery email delivery failed")
            db.execute(delete(PasswordReset).where(PasswordReset.token_hash == sessions.digest(raw)))
            db.commit()
    return PUBLIC_RECOVERY


@router.post("/reset-password", dependencies=[Depends(by_ip("reset-password", 10, 60))])
def reset_password(data: ResetPassword, db: Session = Depends(get_db)):
    record = db.get(PasswordReset, sessions.digest(data.token)) if data.token.startswith("reset_") else None
    if not record:
        raise HTTPException(400, "Enlace inválido o expirado")
    user_id = record.user_id
    # Lock user first so concurrent reset/change/login serialize on the same row.
    db.execute(update(User).where(User.id == user_id).values(password_hash=User.password_hash))
    consumed = db.execute(delete(PasswordReset).where(PasswordReset.token_hash == sessions.digest(data.token),
        PasswordReset.expires_at > sessions.now()))
    if consumed.rowcount != 1:
        db.rollback()
        raise HTTPException(400, "Enlace inválido o expirado")
    db.execute(update(User).where(User.id == user_id).values(password_hash=hash_password(data.new_password)))
    sessions.revoke_all(db, user_id)
    db.commit()
    return {"message": "Contraseña restablecida. Inicia sesión con tu nueva contraseña."}
