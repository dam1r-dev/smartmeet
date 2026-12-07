from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, DeclarativeBase

from .config import settings


class Base(DeclarativeBase):
    pass


def make_engine(url: str | None = None):
    return create_engine(url or settings.database_url, pool_pre_ping=True)


engine = make_engine()
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def init_db(eng=None):
    from . import models  # noqa: F401

    eng = eng or engine
    with eng.begin() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
    Base.metadata.create_all(eng)
    # лёгкая миграция: существующая dev-БД получает новые колонки
    with eng.begin() as conn:
        conn.execute(text("ALTER TABLE events ADD COLUMN IF NOT EXISTS config JSON NOT NULL DEFAULT '{}'"))
        conn.execute(text("ALTER TABLE events ADD COLUMN IF NOT EXISTS admin_token_hash VARCHAR(64)"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_events_admin_token_hash ON events (admin_token_hash)"))
        conn.execute(text("ALTER TABLE participants ADD COLUMN IF NOT EXISTS answers JSON NOT NULL DEFAULT '{}'"))


def get_session():
    with SessionLocal() as s:
        yield s
