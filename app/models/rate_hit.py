from sqlalchemy import Float, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class RateHit(Base):
    """Un intento contado para los límites de tasa compartidos entre instancias."""

    __tablename__ = "rate_hits"
    __table_args__ = (Index("ix_rate_hits_key_at", "key", "at"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    key: Mapped[str] = mapped_column(String(64))  # hash: no se guardan direcciones IP
    at: Mapped[float] = mapped_column(Float)  # segundos desde 1970
