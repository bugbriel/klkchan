from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .database import Base, SessionLocal, engine
from .routers import auth, communities, explore, posts
from .seed import seed_communities


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed_communities(db)
    yield


app = FastAPI(
    title=f"{settings.app_name} API",
    description=settings.tagline,
    version="0.1.0",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

API = "/api/v1"
for r in (auth.router, communities.router, posts.router, explore.router):
    app.include_router(r, prefix=API)


@app.get("/health", tags=["sistema"])
def health():
    return {"status": "ok", "app": settings.app_name}
