from datetime import datetime

from sqlalchemy import DateTime, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.clock import utcnow
from app.core.database import Base


class Translation(Base):
    """Traducción ya pagada de una publicación o un comentario. Sin título ni texto
    significa que el original ya estaba en ese idioma."""

    __tablename__ = "translations"
    __table_args__ = (UniqueConstraint("kind", "target_id", "lang", name="uq_translations_target_lang"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(10))  # post|comment
    target_id: Mapped[int] = mapped_column(Integer)
    lang: Mapped[str] = mapped_column(String(2))
    source_hash: Mapped[str] = mapped_column(String(64))
    title: Mapped[str | None] = mapped_column(Text)
    body: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
