"""Dependencias de FastAPI que aplican límites de tasa (la lógica está en `app/core/ratelimit.py`)."""
from fastapi import Depends, HTTPException, Request

from app.api.deps import get_current_user
from app.core import ratelimit
from app.core.config import settings
from app.models import User


def _enforce(key: tuple, limit: int, seconds: int) -> None:
    wait = ratelimit.hit(key, limit, seconds)
    if wait is not None:
        raise HTTPException(
            429,
            f"Demasiadas solicitudes. Intenta de nuevo en {wait} s.",
            headers={"Retry-After": str(wait)},
        )


def by_ip(name: str, limit: int, seconds: int):
    """Límite por dirección IP (rutas públicas como registro e inicio de sesión)."""

    def dep(request: Request) -> None:
        ip = request.client.host if request.client else "?"
        if settings.trust_proxy:  # solo detrás del proxy de Vercel, que escribe esta cabecera
            ip = request.headers.get("x-forwarded-for", ip).split(",")[0].strip() or ip
        _enforce((name, ip), limit, seconds)

    return dep


def by_user(name: str, limit: int, seconds: int):
    """Límite por usuario autenticado (publicar, comentar, subir, denunciar)."""

    def dep(user: User = Depends(get_current_user)) -> None:
        _enforce((name, user.id), limit, seconds)

    return dep
