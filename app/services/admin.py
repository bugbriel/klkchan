"""Panel de administración del sitio (solo administradores globales)."""
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import schemas as s
from app.core.clock import utcnow
from app.core.errors import Forbidden
from app.models import AdsCampaign, Comment, Community, Post, Report, User


def require_site_admin(user: User) -> None:
    if not user.is_admin:
        raise Forbidden("Solo administradores del sitio")


def _count(db: Session, model, *where) -> int:
    return db.scalar(select(func.count(model.id)).where(*where)) or 0


def overview(db: Session) -> s.AdminOverview:
    now = utcnow()
    d1, d7 = now - timedelta(days=1), now - timedelta(days=7)
    days = []
    for i in range(6, -1, -1):
        start = (now - timedelta(days=i)).replace(hour=0, minute=0, second=0, microsecond=0)
        end = start + timedelta(days=1)
        days.append(
            s.DayCount(
                day=start.date().isoformat(),
                users=_count(db, User, User.created_at >= start, User.created_at < end),
                posts=_count(db, Post, Post.created_at >= start, Post.created_at < end),
                comments=_count(db, Comment, Comment.created_at >= start, Comment.created_at < end),
            )
        )
    return s.AdminOverview(
        users=_count(db, User),
        users_7d=_count(db, User, User.created_at >= d7),
        communities=_count(db, Community),
        posts=_count(db, Post, Post.deleted.is_(False)),
        posts_24h=_count(db, Post, Post.created_at >= d1, Post.deleted.is_(False)),
        comments=_count(db, Comment, Comment.deleted.is_(False)),
        comments_24h=_count(db, Comment, Comment.created_at >= d1, Comment.deleted.is_(False)),
        open_reports=_count(db, Report, Report.status == "open"),
        pending_campaigns=_count(db, AdsCampaign, AdsCampaign.status == "pending"),
        last_7_days=days,
    )
