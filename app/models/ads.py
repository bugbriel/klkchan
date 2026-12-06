"""QA-only ads. Credits are integers, never currency or a payment balance."""
from sqlalchemy import CheckConstraint, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class AdsCompany(Base):
    __tablename__ = "ads_companies"
    __table_args__ = (CheckConstraint("balance_credits >= 0", name="ck_ads_balance"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True)
    name: Mapped[str] = mapped_column(String(80))
    balance_credits: Mapped[int] = mapped_column(Integer, default=0)


class AdsCampaign(Base):
    __tablename__ = "ads_campaigns"
    __table_args__ = (
        CheckConstraint("budget_credits > 0 AND spent_credits >= 0 AND spent_credits <= budget_credits", name="ck_ads_budget"),
        CheckConstraint("ends_at > starts_at", name="ck_ads_dates"),
        CheckConstraint("status IN ('draft','pending','approved','paused','rejected')", name="ck_ads_status"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("ads_companies.id"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    image_url: Mapped[str] = mapped_column(String(1000))
    destination_url: Mapped[str] = mapped_column(String(1000))
    starts_at: Mapped[float] = mapped_column(Float)
    ends_at: Mapped[float] = mapped_column(Float)
    budget_credits: Mapped[int] = mapped_column(Integer)
    spent_credits: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(16), default="draft")
    revision: Mapped[int] = mapped_column(Integer, default=1)
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    review_note: Mapped[str | None] = mapped_column(String(500))


class AdsTarget(Base):
    __tablename__ = "ads_targets"
    campaign_id: Mapped[int] = mapped_column(ForeignKey("ads_campaigns.id"), primary_key=True)
    community_id: Mapped[int] = mapped_column(ForeignKey("communities.id"), primary_key=True)


class AdsDelivery(Base):
    __tablename__ = "ads_deliveries"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    campaign_id: Mapped[int] = mapped_column(ForeignKey("ads_campaigns.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    community_id: Mapped[int] = mapped_column(ForeignKey("communities.id"))
    revision: Mapped[int] = mapped_column(Integer)
    served_at: Mapped[float] = mapped_column(Float)
    expires_at: Mapped[float] = mapped_column(Float)
    view_attempt: Mapped[str | None] = mapped_column(String(36))
    view_started_at: Mapped[float | None] = mapped_column(Float)


class AdsEvent(Base):
    __tablename__ = "ads_events"
    __table_args__ = (
        UniqueConstraint("delivery_id", "kind", name="uq_ads_delivery_kind"),
        CheckConstraint("kind IN ('impression','click')", name="ck_ads_event_kind"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    delivery_id: Mapped[str] = mapped_column(ForeignKey("ads_deliveries.id"))
    campaign_id: Mapped[int] = mapped_column(ForeignKey("ads_campaigns.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    kind: Mapped[str] = mapped_column(String(16))
    created_at: Mapped[float] = mapped_column(Float)


class AdsCharge(Base):
    __tablename__ = "ads_charges"
    __table_args__ = (CheckConstraint("credits = 1", name="ck_ads_charge"),)
    # DB uniqueness across ALL communities, devices and deliveries.
    campaign_id: Mapped[int] = mapped_column(ForeignKey("ads_campaigns.id"), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    delivery_id: Mapped[str] = mapped_column(ForeignKey("ads_deliveries.id"), unique=True)
    credits: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[float] = mapped_column(Float)


class AdsCreditGrant(Base):
    __tablename__ = "ads_credit_grants"
    __table_args__ = (CheckConstraint("credits > 0", name="ck_ads_grant"),)
    company_id: Mapped[int] = mapped_column(ForeignKey("ads_companies.id"), primary_key=True)
    request_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    admin_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    credits: Mapped[int] = mapped_column(Integer)
