"""Almacén de límites de tasa en memoria (ventana deslizante).

Suficiente para una sola instancia; con varias instancias o balanceador conviene moverlo a
Redis. Aquí solo vive la lógica; las dependencias de FastAPI están en `app/api/rate_limits.py`.
"""
import time
from collections import defaultdict, deque

from app.core.config import settings

_hits: dict[tuple, deque] = defaultdict(deque)


def reset() -> None:
    _hits.clear()


def hit(key: tuple, limit: int, seconds: int) -> int | None:
    """Registra un intento. Devuelve los segundos de espera si se superó el límite, si no `None`."""
    if not settings.rate_limit_enabled:
        return None
    now = time.monotonic()
    q = _hits[key]
    while q and now - q[0] > seconds:
        q.popleft()
    if len(q) >= limit:
        return max(1, int(seconds - (now - q[0])))
    q.append(now)
    return None
