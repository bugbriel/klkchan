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
