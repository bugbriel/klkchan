from fastapi import APIRouter

from app.api.v1 import (
    admin,
    ads,
    auth,
    comments,
    communities,
    explore,
    moderation,
    notifications,
    posts,
    search,
    site,
    uploads,
    users,
)

api_router = APIRouter(prefix="/api/v1")
for module in (
    admin,
    ads,
    auth,
    users,
    communities,
    posts,
    comments,
    explore,
    search,
    site,
    notifications,
    moderation,
    uploads,
):
    api_router.include_router(module.router)
