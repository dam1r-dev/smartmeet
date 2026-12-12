import secrets
import uuid
from datetime import datetime, timezone

from pgvector.sqlalchemy import Vector
from sqlalchemy import JSON, BigInteger, Boolean, DateTime, ForeignKey, Integer, LargeBinary, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from .cardcode import random_code
from .db import Base
from .schemas import default_config

DIM = 384


def now():
    return datetime.now(timezone.utc)


class Event(Base):
    __tablename__ = "events"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    config: Mapped[dict] = mapped_column(JSON, default=default_config, server_default="{}")
    admin_token_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)


class Participant(Base):
    __tablename__ = "participants"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(60))
    role: Mapped[str] = mapped_column(String(80), default="")
    offer: Mapped[str] = mapped_column(Text)
    seek: Mapped[str] = mapped_column(Text)
    interests: Mapped[list] = mapped_column(JSON, default=list)
    goal: Mapped[str] = mapped_column(String(20))
    goal_text: Mapped[str | None] = mapped_column(String(80), nullable=True)
    contacts: Mapped[dict] = mapped_column(JSON, default=dict)
    answers: Mapped[dict] = mapped_column(JSON, default=dict, server_default="{}")
    is_bot: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")  # демо-участник: отвечает взаимным лайком
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    card_code: Mapped[str] = mapped_column(String(12), unique=True, index=True, default=random_code)
    # Telegram: chat_id после /start <код>; tg_link_code — одноразовая ссылка привязки (не токен входа)
    tg_chat_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    tg_link_code: Mapped[str | None] = mapped_column(String(24), unique=True, index=True, default=lambda: secrets.token_urlsafe(12))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    offer_vec = mapped_column(Vector(DIM))
    seek_vec = mapped_column(Vector(DIM))
    interest_vec = mapped_column(Vector(DIM))


class Material(Base):
    __tablename__ = "materials"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(10))
    title: Mapped[str] = mapped_column(String(120))
    url: Mapped[str] = mapped_column(String(1000))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class EventPhoto(Base):
    """Фото галереи события. Байты лежат в БД (не в config), отдаются отдельным эндпоинтом."""
    __tablename__ = "event_photos"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    content_type: Mapped[str] = mapped_column(String(20))
    data: Mapped[bytes] = mapped_column(LargeBinary)
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    position: Mapped[int] = mapped_column(Integer, default=0)
    caption: Mapped[str | None] = mapped_column(String(140), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Like(Base):
    __tablename__ = "likes"
    __table_args__ = (UniqueConstraint("participant_id", "target_id"),)
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    participant_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("participants.id", ondelete="CASCADE"), index=True)
    target_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("participants.id", ondelete="CASCADE"), index=True)
    action: Mapped[str] = mapped_column(String(8))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
