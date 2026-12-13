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
        conn.execute(text("ALTER TABLE event_map ADD COLUMN IF NOT EXISTS watermark VARCHAR(60)"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_events_admin_token_hash ON events (admin_token_hash)"))
        conn.execute(text("ALTER TABLE participants ADD COLUMN IF NOT EXISTS answers JSON NOT NULL DEFAULT '{}'"))
        conn.execute(text("ALTER TABLE participants ADD COLUMN IF NOT EXISTS goal_text VARCHAR(80)"))
        conn.execute(text("ALTER TABLE participants ADD COLUMN IF NOT EXISTS is_bot BOOLEAN NOT NULL DEFAULT FALSE"))
        conn.execute(text("ALTER TABLE participants ADD COLUMN IF NOT EXISTS card_code VARCHAR(12)"))
        conn.execute(text("ALTER TABLE participants ADD COLUMN IF NOT EXISTS tg_chat_id BIGINT"))
        conn.execute(text("ALTER TABLE participants ADD COLUMN IF NOT EXISTS tg_link_code VARCHAR(24)"))
        conn.execute(text("ALTER TABLE participants ADD COLUMN IF NOT EXISTS login_code_hash VARCHAR(64)"))
        conn.execute(text("ALTER TABLE participants ADD COLUMN IF NOT EXISTS login_code_expires TIMESTAMPTZ"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_participants_login_code_hash ON participants (login_code_hash)"))
        for ddl in ("level VARCHAR(12)", "skills JSON", "languages JSON", "work_format VARCHAR(10)", "bio VARCHAR(280)",
                    "avatar_version INTEGER"):
            conn.execute(text(f"ALTER TABLE participants ADD COLUMN IF NOT EXISTS {ddl}"))
        conn.execute(text("UPDATE participants SET tg_link_code = substr(md5(random()::text || id::text), 1, 16) WHERE tg_link_code IS NULL"))
        conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_participants_tg_link_code ON participants (tg_link_code)"))
    # карта события
    with eng.begin() as conn:
        conn.execute(text("ALTER TABLE participants ADD COLUMN IF NOT EXISTS map_visible BOOLEAN NOT NULL DEFAULT TRUE"))
        conn.execute(text("ALTER TABLE participants ADD COLUMN IF NOT EXISTS checkins_count INTEGER NOT NULL DEFAULT 0"))
    # коды карт для участников, зарегистрированных до появления карт
    from .cardcode import random_code

    with eng.begin() as conn:
        ids = [r[0] for r in conn.execute(text("SELECT id FROM participants WHERE card_code IS NULL"))]
        if ids:
            used = {r[0] for r in conn.execute(text("SELECT card_code FROM participants WHERE card_code IS NOT NULL"))}
            for pid in ids:
                code = random_code()
                while code in used:
                    code = random_code()
                used.add(code)
                conn.execute(text("UPDATE participants SET card_code = :c WHERE id = :i"), {"c": code, "i": pid})
        conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_participants_card_code ON participants (card_code)"))


def get_session():
    with SessionLocal() as s:
        yield s
