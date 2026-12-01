import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.seed import seed_communities


@pytest.fixture(autouse=True)
def _no_rate_limit(monkeypatch):
    """Los tests no deben chocar con los límites; el test de límites los activa a propósito."""
    from app import ratelimit
    from app.config import settings

    monkeypatch.setattr(settings, "rate_limit_enabled", False)
    ratelimit.reset()
    yield
    ratelimit.reset()


@pytest.fixture()
def client():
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
    # No usar `with TestClient` para no ejecutar el lifespan (usa la BD real).
    yield TestClient(app)
    app.dependency_overrides.clear()


def signup(client, username, password="clave-segura-1"):
    r = client.post(
        "/api/v1/auth/register",
        json={"username": username, "email": f"{username}@example.com", "password": password},
    )
    assert r.status_code == 201, r.text
    r = client.post("/api/v1/auth/token", data={"username": username, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}
