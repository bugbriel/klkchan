from fastapi import APIRouter

from app.api.v1 import (
    ads,
    auth,
    comments,
    communities,
    explore,
    moderation,
    notifications,
    posts,
    search,
    uploads,
    users,
)

api_router = APIRouter(prefix="/api/v1")
for module in (
    ads,
    auth,
    users,
    communities,
    posts,
    comments,
    explore,
    search,
    notifications,
    moderation,
    uploads,
):
    api_router.include_router(module.router)
