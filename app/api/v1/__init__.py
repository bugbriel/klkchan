from fastapi import APIRouter

from app.api.v1 import (
    admin,
    ads,
    auth,
    chat,
    comments,
    communities,
    explore,
    moderation,
    notifications,
    oauth,
    posts,
    recommend,
    search,
    site,
    translations,
    uploads,
    users,
)

api_router = APIRouter(prefix="/api/v1")
for module in (
    admin,
    ads,
    auth,
    oauth,
    chat,
    users,
    communities,
    posts,
    recommend,
    comments,
    explore,
    search,
    site,
    notifications,
    moderation,
    translations,
    uploads,
):
    api_router.include_router(module.router)
