"""Almacén de límites de tasa en memoria (ventana deslizante).

En local cuenta en memoria. Con `rate_limit_shared` (Vercel) cuenta en la base, para que
todas las instancias compartan el mismo límite. Aquí solo vive la lógica; las dependencias de FastAPI están en `app/api/rate_limits.py`.
"""
import hashlib
import logging
import random
import time
from collections import defaultdict, deque

from sqlalchemy import delete, func, select, text

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.rate_hit import RateHit

log = logging.getLogger(__name__)
_LONGEST_WINDOW = 24 * 3600

_hits: dict[tuple, deque] = defaultdict(deque)


def reset() -> None:
    _hits.clear()


def hit(key: tuple, limit: int, seconds: int) -> int | None:
    """Registra un intento. Devuelve los segundos de espera si se superó el límite, si no `None`."""
    if not settings.rate_limit_enabled:
        return None
    if settings.rate_limit_shared:
        try:
            return _hit_shared(key, limit, seconds)
        except Exception:  # sin base no se bloquea a todos: se cuenta en memoria
            log.exception("No se pudo contar el límite en la base")
    now = time.monotonic()
    q = _hits[key]
    while q and now - q[0] > seconds:
        q.popleft()
    if len(q) >= limit:
        return max(1, int(seconds - (now - q[0])))
    q.append(now)
    return None


def _hit_shared(key: tuple, limit: int, seconds: int) -> int | None:
    digest = hashlib.sha256(f"{settings.secret_key}:{key}".encode()).hexdigest()
    now = time.time()
    with SessionLocal() as db, db.begin():
        if db.get_bind().dialect.name == "postgresql":
            # Dos peticiones simultáneas de la misma clave se cuentan una tras otra.
            db.execute(text("SELECT pg_advisory_xact_lock(hashtext(:k))"), {"k": digest})
        db.execute(delete(RateHit).where(RateHit.key == digest, RateHit.at <= now - seconds))
        if random.random() < 0.01:  # limpieza de claves que ya no vuelven
            db.execute(delete(RateHit).where(RateHit.at <= now - _LONGEST_WINDOW))
        count, oldest = db.execute(
            select(func.count(RateHit.id), func.min(RateHit.at)).where(RateHit.key == digest)
        ).one()
        if count >= limit:
            return max(1, int(seconds - (now - oldest)))
        db.add(RateHit(key=digest, at=now))
    return None
