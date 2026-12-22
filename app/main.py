import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import DataError

from app.api.v1 import api_router
from app.core.config import settings
from app.core.database import SessionLocal
from app.core.errors import AppError
from app.core.migrate import upgrade_to_head
from app.services.seed import seed_communities


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.serverless and "localhost" in f"{settings.frontend_url} {settings.cors_origins}":
        logging.getLogger("klkchan").warning("CORS_ORIGINS/FRONTEND_URL siguen en localhost: nadie podrá iniciar sesión")
    if settings.migrate_on_startup:
        upgrade_to_head()
    # En Vercel solo se cargan si se pidió migrar al arrancar (o con scripts/release.py).
    if settings.migrate_on_startup or not settings.serverless:
        with SessionLocal() as db:
            seed_communities(db)
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title=f"{settings.app_name} API",
        description=settings.tagline,
        version="0.3.0",
        lifespan=lifespan,
        # La documentación interactiva no se publica en el despliegue.
        docs_url=None if settings.serverless else "/docs",
        redoc_url=None if settings.serverless else "/redoc",
        openapi_url=None if settings.serverless else "/openapi.json",
    )

    @app.middleware("http")
    async def reject_negative_paging(request: Request, call_next):
        # PostgreSQL responde 500 ante un offset/limit negativo (SQLite lo tolera).
        for name in ("offset", "limit"):
            if request.query_params.get(name, "").startswith("-"):
                return JSONResponse({"detail": f"{name} no puede ser negativo"}, status_code=422)
        return await call_next(request)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Retry-After", "Date"],
    )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        # Evita que el navegador "adivine" el tipo de los archivos subidos (/media).
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return response

    @app.exception_handler(AppError)
    async def app_error_handler(request: Request, exc: AppError):
        return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(request: Request, exc: RequestValidationError):
        # Pydantic's input/ctx can echo passwords or recovery tokens.
        return JSONResponse({"detail": [
            {key: error[key] for key in ("loc", "msg", "type")}
            for error in exc.errors()
        ]}, status_code=422)

    @app.exception_handler(DataError)
    async def database_data_error(request: Request, exc: DataError):
        # Texto con caracteres que PostgreSQL no admite (p. ej. NUL) o demasiado largo.
        return JSONResponse({"detail": "Datos no válidos"}, status_code=400)

    app.include_router(api_router)
    # Imágenes subidas (nombres aleatorios, solo formatos de imagen validados al subir).
    app.mount(
        "/media", StaticFiles(directory=settings.upload_dir, check_dir=False), name="media"
    )

    @app.get("/health", tags=["sistema"])
    def health():
        return {"status": "ok", "app": settings.app_name}

    return app


app = create_app()
