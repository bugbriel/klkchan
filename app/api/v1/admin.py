from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.deps import get_current_user, get_db
from app.models import User
from app.services import admin, site_settings

router = APIRouter(prefix="/admin", tags=["administración"])


@router.get("/overview", response_model=s.AdminOverview, summary="Resumen del sitio (solo administradores)")
def overview(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    admin.require_site_admin(user)
    return admin.overview(db)


@router.get("/users", response_model=list[s.AdminUserOut], summary="Buscar usuarios (solo administradores)")
def users(
    q: str | None = None,
    status: Literal["all", "suspended", "admins"] = "all",
    limit: int = 30,
    offset: int = 0,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    admin.require_site_admin(user)
    return admin.list_users(db, q, status, limit, offset)


@router.post("/users/{user_id}/suspend", response_model=s.AdminUserOut)
def suspend_user(user_id: int, data: s.SuspendIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    admin.require_site_admin(user)
    return admin.suspend(db, user, user_id, data.reason)


@router.post("/users/{user_id}/unsuspend", response_model=s.AdminUserOut)
def unsuspend_user(user_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    admin.require_site_admin(user)
    return admin.unsuspend(db, user, user_id)


@router.post("/users/{user_id}/role", response_model=s.AdminUserOut)
def set_user_role(user_id: int, data: s.RoleIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    admin.require_site_admin(user)
    return admin.set_role(db, user, user_id, data.is_admin)


@router.post("/users/{user_id}/verify", response_model=s.AdminUserOut)
def set_user_verified(user_id: int, data: s.VerifyIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    admin.require_site_admin(user)
    return admin.set_verified(db, user, user_id, data.verified)


@router.get("/audit", response_model=list[s.AuditEntryOut], summary="Registro de auditoría (solo administradores)")
def audit_log(
    action: str | None = None,
    q: str | None = None,
    limit: int = 50,
    offset: int = 0,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    admin.require_site_admin(user)
    return admin.audit_entries(db, action, q, limit, offset)


@router.get("/communities", response_model=list[s.AdminCommunityOut], summary="Comunidades (solo administradores)")
def communities(
    q: str | None = None,
    status: Literal["all", "active", "archived"] = "all",
    limit: int = 30,
    offset: int = 0,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    admin.require_site_admin(user)
    return admin.list_communities(db, q, status, limit, offset)


@router.post("/communities/{slug}/archive", response_model=s.AdminCommunityOut)
def archive_community(slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    admin.require_site_admin(user)
    return admin.set_archived(db, user, slug, True)


@router.post("/communities/{slug}/unarchive", response_model=s.AdminCommunityOut)
def unarchive_community(slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    admin.require_site_admin(user)
    return admin.set_archived(db, user, slug, False)


@router.post("/communities/{slug}/moderators", response_model=s.AdminCommunityOut)
def add_moderator(slug: str, data: s.ModeratorIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    admin.require_site_admin(user)
    return admin.add_moderator(db, user, slug, data.username)


@router.delete("/communities/{slug}/moderators/{username}", response_model=s.AdminCommunityOut)
def remove_moderator(slug: str, username: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    admin.require_site_admin(user)
    return admin.remove_moderator(db, user, slug, username)


@router.get("/content", response_model=list[s.AdminContentOut], summary="Buscar publicaciones y comentarios (solo administradores)")
def content(
    kind: Literal["post", "comment"] = "post",
    q: str | None = None,
    status: Literal["all", "visible", "deleted"] = "all",
    limit: int = 30,
    offset: int = 0,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    admin.require_site_admin(user)
    return admin.list_content(db, kind, q, status, limit, offset)


@router.post("/content/{kind}/{target_id}/remove", response_model=s.AdminContentOut)
def remove_content(kind: Literal["post", "comment"], target_id: int, data: s.ContentActionIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    admin.require_site_admin(user)
    return admin.remove_content(db, user, kind, target_id, data.reason)


@router.post("/content/{kind}/{target_id}/restore", response_model=s.AdminContentOut)
def restore_content(kind: Literal["post", "comment"], target_id: int, data: s.ContentActionIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    admin.require_site_admin(user)
    return admin.restore_content(db, user, kind, target_id, data.reason)


@router.get("/settings", response_model=s.SiteSettings, summary="Ajustes del sitio (solo administradores)")
def get_settings(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    admin.require_site_admin(user)
    return site_settings.get(db)


@router.put("/settings", response_model=s.SiteSettings)
def put_settings(data: s.SiteSettings, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    admin.require_site_admin(user)
    return site_settings.update(db, user, data)
