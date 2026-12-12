from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/.env — независимо от папки, из которой запущен сервер или скрипт
ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_FILE, extra="ignore")

    database_url: str = "postgresql+psycopg://smartmeet:smartmeet@localhost:5432/smartmeet"
    embedder: str = "hash"  # hash | e5
    cors_origins: str = "http://localhost:3000"
    # ключ владельца платформы: без него POST /events закрыт (события — по заявке)
    platform_key: str = ""
    # адрес веб-клиента для ссылок, которые печатает scripts/create_event.py
    web_url: str = "http://localhost:3000"
    # Telegram-бот уведомлений о мэтчах: включён, только если заданы токен и username
    telegram_bot_token: str = ""
    telegram_bot_username: str = ""  # без @
    telegram_webhook_secret: str = ""
    # /docs, /redoc, /openapi.json — только по ENABLE_DOCS=1 (локальная разработка)
    enable_docs: bool = False

    @field_validator("database_url")
    @classmethod
    def _psycopg_driver(cls, v: str) -> str:
        # Neon, Render и др. выдают postgres:// или postgresql:// — нам нужен драйвер psycopg 3
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix):]
        return v

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
