from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.pool import NullPool

from app.core.config import settings

_connect_args = (
    {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
)
_options: dict = {"connect_args": _connect_args}
if not settings.database_url.startswith("sqlite"):
    _options["pool_pre_ping"] = True  # Neon suspende la base tras un rato sin uso
    if settings.serverless:
        # Cada función es efímera: el pool lo pone Neon (usa su URL "-pooler").
        _options["poolclass"] = NullPool
        _options["connect_args"] = {"prepare_threshold": None}
engine = create_engine(settings.database_url, **_options)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass
