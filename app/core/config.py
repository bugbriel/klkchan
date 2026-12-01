import secrets

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "KLKChan"
    tagline: str = "Aquí se habla de todo"
    # En producción: postgresql+psycopg://user:pass@host/klkchan
    database_url: str = "sqlite:///./klkchan.db"
    # Aplica las migraciones de Alembic al arrancar (útil en desarrollo).
    migrate_on_startup: bool = True
    # Si no defines SECRET_KEY se genera una al azar (los tokens caducan al reiniciar).
    secret_key: str = secrets.token_urlsafe(48)
    access_token_expire_minutes: int = 60 * 24 * 7
    rate_limit_enabled: bool = True
    upload_dir: str = "uploads"
    max_upload_bytes: int = 5 * 1024 * 1024
    cors_origins: list[str] = ["http://localhost:3000"]


settings = Settings()
