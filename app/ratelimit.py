"""Límites de tasa en memoria (ventana deslizante). Suficiente para una sola instancia;
con varias instancias o balanceador conviene moverlo a Redis."""
import time
from collections import defaultdict, deque

from fastapi import Depends, HTTPException, Request

from .config import settings
from .deps import get_current_user
from .models import User

_hits: dict[tuple, deque] = defaultdict(deque)


def reset() -> None:
    _hits.clear()


def _check(key: tuple, limit: int, seconds: int) -> None:
    if not settings.rate_limit_enabled:
        return
    now = time.monotonic()
    q = _hits[key]
    while q and now - q[0] > seconds:
        q.popleft()
    if len(q) >= limit:
        wait = max(1, int(seconds - (now - q[0])))
        raise HTTPException(
            429,
            f"Demasiadas solicitudes. Intenta de nuevo en {wait} s.",
            headers={"Retry-After": str(wait)},
        )
    q.append(now)


def by_ip(name: str, limit: int, seconds: int):
    """Límite por dirección IP (para rutas públicas como registro e inicio de sesión)."""

    def dep(request: Request) -> None:
        ip = request.client.host if request.client else "?"
        _check((name, ip), limit, seconds)

    return dep


def by_user(name: str, limit: int, seconds: int):
    """Límite por usuario autenticado (publicar, comentar, subir, denunciar)."""

    def dep(user: User = Depends(get_current_user)) -> None:
        _check((name, user.id), limit, seconds)

    return dep
