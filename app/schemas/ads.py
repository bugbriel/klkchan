from typing import Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, HttpUrl, field_validator, model_validator

from app.schemas.common import UtcDatetime


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class CompanyCreate(Input):
    name: str = Field(min_length=2, max_length=80)


class CompanyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    balance_credits: int


class CampaignInput(Input):
    title: str = Field(min_length=3, max_length=200)
    image_url: str = Field(max_length=1000)
    destination_url: str = Field(max_length=1000)
    community_ids: list[int] = Field(min_length=1, max_length=50)
    starts_at: AwareDatetime
    ends_at: AwareDatetime
    budget_credits: int = Field(gt=0, le=1000000, strict=True, description="Créditos ficticios QA; 1 por cuenta única/campaña.")

    @field_validator("image_url", "destination_url")
    @classmethod
    def http_url(cls, value):
        url = HttpUrl(value)
        if url.username or url.password:
            raise ValueError("No se permiten credenciales en enlaces")
        if len(str(url)) > 1000:  # los acentos se codifican y alargan la URL
            raise ValueError("La URL es demasiado larga")
        return str(url)

    @field_validator("community_ids")
    @classmethod
    def unique_communities(cls, value):
        if len(value) != len(set(value)) or any(i <= 0 for i in value):
            raise ValueError("Comunidades inválidas o duplicadas")
        return value

    @model_validator(mode="after")
    def dates(self):
        if self.ends_at <= self.starts_at:
            raise ValueError("La fecha final debe ser posterior al inicio")
        return self


class CampaignEdit(CampaignInput):
    expected_revision: int = Field(gt=0, description="Control de concurrencia: 409 si cambió la revisión.")


class CampaignOut(BaseModel):
    id: int
    company_id: int
    company: str
    title: str
    image_url: str
    destination_url: str
    community_ids: list[int]
    starts_at: UtcDatetime
    ends_at: UtcDatetime
    budget_credits: int
    spent_credits: int
    status: Literal["draft", "pending", "approved", "paused", "rejected"]
    revision: int
    review_note: str | None


class Revision(Input):
    expected_revision: int = Field(gt=0)


class Review(Revision):
    decision: Literal["approve", "reject"]
    note: str = Field(default="", max_length=500)


class Grant(Input):
    request_id: UUID
    credits: int = Field(gt=0, le=1000000, strict=True)


class Serve(Input):
    community_id: int = Field(gt=0)


class DeliveryOut(BaseModel):
    delivery_id: str
    company: str
    title: str
    image_url: str
    destination_url: str
    expires_at: UtcDatetime


class ViewAttempt(Input):
    attempt_id: UUID


class EventInput(Input):
    kind: Literal["impression", "click"]
    attempt_id: UUID | None = None
    visible_ms: int = Field(default=0, ge=0)
    visible_fraction: float = Field(default=0, ge=0, le=1)
    tab_active: bool = False


class EventOut(BaseModel):
    processed: bool
    charged_credits: int


class Metrics(BaseModel):
    impressions: int
    unique_accounts: int
    clicks: int
    charged_accounts: int
    spent_credits: int
    budget_credits: int


class Availability(BaseModel):
    enabled: bool
    unit: str = "QA test credit"
