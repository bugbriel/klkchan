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
    access_token_expire_minutes: int = 15
    refresh_token_days: int = 7
    reset_token_minutes: int = 30
    auth_cookie_secure: bool = False
    frontend_url: str = "http://localhost:3000"
    smtp_host: str = "localhost"
    smtp_port: int = 1025
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = False
    mail_from: str = "no-reply@example.com"
    rate_limit_enabled: bool = True
    upload_dir: str = "uploads"
    max_upload_bytes: int = 5 * 1024 * 1024
    cors_origins: list[str] = ["http://localhost:3000"]
    app_env: str = "development"
    ads_qa_enabled: bool = False
    ads_qa_user_ids: list[int] = []


settings = Settings()
