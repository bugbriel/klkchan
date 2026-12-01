import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401  (registra las tablas en Base.metadata)
from app.api.deps import get_db
from app.core import ratelimit
from app.core.config import settings
from app.core.database import Base
from app.main import app
from app.services.seed import seed_communities


@pytest.fixture(autouse=True)
def _no_rate_limit(monkeypatch):
    """Los tests no deben chocar con los límites; los tests de límites los activan a propósito."""
    monkeypatch.setattr(settings, "rate_limit_enabled", False)
    ratelimit.reset()
    yield
    ratelimit.reset()


@pytest.fixture()
def client():
    """Cliente con una base SQLite en memoria, ya con las comunidades iniciales."""
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    with Session() as db:
        seed_communities(db)

    def override():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override
    # No usar `with TestClient`: así no se ejecuta el lifespan (que usa la base real).
    yield TestClient(app)
    app.dependency_overrides.clear()
