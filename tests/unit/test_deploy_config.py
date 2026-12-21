"""Configuración de despliegue (Vercel + Neon)."""
import pytest
from pydantic import ValidationError

from app.core.config import Settings

NEON = "postgresql://usuario:clave@ep-demo-pooler.neon.tech/klkchan?sslmode=require"
KEY = "k" * 32


@pytest.fixture(autouse=True)
def _clean_env(monkeypatch):
    for name in Settings.model_fields:
        monkeypatch.delenv(name.upper(), raising=False)
    monkeypatch.delenv("VERCEL", raising=False)


def _vercel(monkeypatch, **env):
    monkeypatch.setenv("VERCEL", "1")
    for name, value in env.items():
        monkeypatch.setenv(name, value)
    return Settings(_env_file=None)


@pytest.mark.parametrize("scheme", ["postgresql://", "postgres://"])
def test_neon_url_uses_psycopg(monkeypatch, scheme):
    monkeypatch.setenv("DATABASE_URL", NEON.replace("postgresql://", scheme))
    url = Settings(_env_file=None).database_url
    assert url == NEON.replace("postgresql://", "postgresql+psycopg://")


@pytest.mark.parametrize("secret", [None, "corta", "k" * 31])
def test_vercel_requires_secret_key(monkeypatch, secret):
    env = {"DATABASE_URL": NEON}
    if secret is not None:
        env["SECRET_KEY"] = secret
    with pytest.raises(ValidationError, match="SECRET_KEY"):
        _vercel(monkeypatch, **env)


@pytest.mark.parametrize("url", [None, "sqlite:///./klkchan.db"])
def test_vercel_rejects_sqlite(monkeypatch, url):
    env = {"SECRET_KEY": KEY}
    if url is not None:
        env["DATABASE_URL"] = url
    with pytest.raises(ValidationError, match="DATABASE_URL"):
        _vercel(monkeypatch, **env)


def test_vercel_safe_defaults(monkeypatch):
    s = _vercel(monkeypatch, SECRET_KEY=KEY, DATABASE_URL=NEON)
    assert s.auth_cookie_secure is True
    assert s.trust_proxy is True
    assert s.migrate_on_startup is False
    assert s.max_upload_bytes == 4 * 1024 * 1024


def test_vercel_domain_is_the_default_origin(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("VERCEL_PROJECT_PRODUCTION_URL", "klk.vercel.app")
    monkeypatch.delenv("CORS_ORIGINS", raising=False)
    monkeypatch.delenv("FRONTEND_URL", raising=False)
    monkeypatch.delenv("VERCEL_URL", raising=False)
    s = Settings(secret_key=KEY, database_url=NEON, _env_file=None)
    assert s.frontend_url == "https://klk.vercel.app" and s.cors_origins == ["https://klk.vercel.app"]


@pytest.mark.parametrize("empty", [None, ""])
def test_session_key_is_derived_from_database_password(monkeypatch, empty):
    env = {"DATABASE_URL": "postgresql://u:clave-larga-de-neon@host/db"}
    if empty is not None:
        env["SECRET_KEY"] = empty
    a, b = _vercel(monkeypatch, **env), _vercel(monkeypatch, **env)
    assert len(a.secret_key) == 64 and a.secret_key == b.secret_key


def test_empty_database_url_is_refused(monkeypatch):
    with pytest.raises(ValidationError, match="DATABASE_URL"):
        _vercel(monkeypatch, DATABASE_URL="", SECRET_KEY=KEY)
