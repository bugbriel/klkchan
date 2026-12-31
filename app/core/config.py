import hashlib
import hmac
import os
import secrets

from urllib.parse import urlsplit

from pydantic import field_validator, model_validator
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
    # Entrada con Google y Facebook: sin estas claves los botones no aparecen.
    google_client_id: str = ""
    google_client_secret: str = ""
    facebook_app_id: str = ""
    facebook_app_secret: str = ""
    # Dirección pública del API para volver de Google/Facebook. Vacío = la de la web en Vercel.
    oauth_redirect_base: str = ""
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
    # Almacenamiento de imágenes: con este token se usa Vercel Blob; sin él, la carpeta local.
    blob_read_write_token: str = ""
    # Traducción de publicaciones y comentarios (DeepL). Vacío = desactivada.
    deepl_api_key: str = ""
    blob_store_id: str = ""  # alternativa con la autenticación OIDC de Vercel
    # Detrás del proxy de Vercel la IP real llega en X-Forwarded-For.
    trust_proxy: bool = False
    # Límites de tasa en la base (compartidos entre instancias). En Vercel se activa solo.
    rate_limit_shared: bool = False

    @field_validator("database_url")
    @classmethod
    def _use_psycopg(cls, v: str) -> str:
        # Neon entrega postgresql://…; SQLAlchemy necesita indicar el conector psycopg (v3).
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix):]
        return v

    @property
    def use_blob(self) -> bool:
        return bool(self.blob_read_write_token or self.blob_store_id)

    @property
    def serverless(self) -> bool:
        return bool(os.environ.get("VERCEL"))

    @model_validator(mode="after")
    def _deployment_defaults(self):
        if not self.serverless:
            return self
        # En Vercel cada instancia nueva tendría otra clave y otra base: mejor no arrancar.
        if not self.database_url.startswith("postgresql"):
            raise ValueError("Define DATABASE_URL con la base de Neon en las variables de Vercel")
        if "secret_key" not in self.model_fields_set or not self.secret_key.strip():
            # Sin SECRET_KEY: se deriva de la contraseña de la base, estable entre instancias.
            # Quien conozca esa cadena ya controla todos los datos.
            password = urlsplit(self.database_url).password or ""
            if len(password) < 12:
                raise ValueError("Define SECRET_KEY (al menos 32 caracteres) en las variables de Vercel")
            self.secret_key = hmac.new(password.encode(), b"klkchan-jwt", hashlib.sha256).hexdigest()
        elif len(self.secret_key) < 32:
            raise ValueError("SECRET_KEY debe tener al menos 32 caracteres")
        defaults = {"auth_cookie_secure": True, "trust_proxy": True, "migrate_on_startup": False,
                    "rate_limit_shared": True,
                    "max_upload_bytes": 4 * 1024 * 1024}  # Vercel limita cada petición a 4.5 MB
        for name, value in defaults.items():
            if name not in self.model_fields_set:
                setattr(self, name, value)
        # Vercel informa el dominio del proyecto: web y API lo comparten.
        hosts = [os.environ.get(n) for n in ("VERCEL_PROJECT_PRODUCTION_URL", "VERCEL_URL")]
        urls = [f"https://{h}" for h in hosts if h]
        if urls:
            if "frontend_url" not in self.model_fields_set:
                self.frontend_url = urls[0]
            if "cors_origins" not in self.model_fields_set:
                self.cors_origins = urls
        return self


settings = Settings()
