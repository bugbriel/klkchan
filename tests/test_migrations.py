from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import create_engine, inspect

import app.models  # noqa: F401
from app.core.config import settings
from app.core.database import Base
from app.core.migrate import alembic_config, upgrade_to_head


def test_migrations_create_exactly_the_model_schema(tmp_path, monkeypatch):
    """Si alguien cambia un modelo sin crear su migración, este test falla."""
    url = f"sqlite:///{(tmp_path / 'm.db').as_posix()}"
    monkeypatch.setattr(settings, "database_url", url)
    upgrade_to_head()

    engine = create_engine(url)
    with engine.connect() as conn:
        diff = compare_metadata(MigrationContext.configure(conn, opts={"compare_type": True}), Base.metadata)
    assert diff == []
    tables = set(inspect(engine).get_table_names())
    assert {"users", "communities", "posts", "comments", "votes", "reports", "notifications"} <= tables


def test_migrations_can_be_reverted(tmp_path, monkeypatch):
    url = f"sqlite:///{(tmp_path / 'r.db').as_posix()}"
    monkeypatch.setattr(settings, "database_url", url)
    upgrade_to_head()
    command.downgrade(alembic_config(), "base")
    assert set(inspect(create_engine(url)).get_table_names()) <= {"alembic_version"}


def test_existing_account_survives_auth_migration(tmp_path, monkeypatch):
    from sqlalchemy import text
    from sqlalchemy.orm import sessionmaker
    from fastapi.testclient import TestClient
    from app.api.deps import get_db
    from app.main import create_app
    from app.core.security import hash_password
    url = f"sqlite:///{(tmp_path / 'legacy.db').as_posix()}"
    monkeypatch.setattr(settings, 'database_url', url)
    command.upgrade(alembic_config(), '0001')
    engine = create_engine(url, connect_args={'check_same_thread': False})
    with engine.begin() as conn:
        conn.execute(text("INSERT INTO users (username,email,password_hash,is_admin,created_at) VALUES (:name,:email,:password,0,CURRENT_TIMESTAMP)"),
            {'name': 'legacy', 'email': 'legacy@example.com', 'password': hash_password('old-password')})
    upgrade_to_head()
    factory = sessionmaker(engine, expire_on_commit=False)
    def db_override():
        with factory() as db:
            yield db
    instance = create_app()
    instance.dependency_overrides[get_db] = db_override
    client = TestClient(instance)
    response = client.post('/api/v1/auth/token', data={'username': 'legacy', 'password': 'old-password'})
    assert response.status_code == 200
    assert set(response.json()) == {'access_token', 'token_type'}
    assert client.get('/api/v1/users/me', headers={'Authorization': 'Bearer ' + response.json()['access_token']}).status_code == 200
    engine.dispose()
