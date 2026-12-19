from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api.v1 import api_router
from app.core.config import settings
from app.core.database import SessionLocal
from app.core.errors import AppError
from app.core.migrate import upgrade_to_head
from app.services.seed import seed_communities


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.migrate_on_startup:
        upgrade_to_head()
    with SessionLocal() as db:
        seed_communities(db)
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title=f"{settings.app_name} API",
        description=settings.tagline,
        version="0.3.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Retry-After"],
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
