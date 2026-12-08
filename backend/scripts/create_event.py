"""Создать событие по заявке и получить ссылки (из папки backend):

    python -m scripts.create_event "AI Hackathon Almaty" --slug ai-hack-almaty --scenario hackathon

Печатает ссылку для участников и ссылку организатора с токеном — её отправляете организатору.
Токен показывается один раз: в базе хранится только его хэш. Адрес сайта — WEB_URL в backend/.env.
"""
import argparse
import re
import secrets
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select  # noqa: E402

from app.config import settings  # noqa: E402
from app.db import SessionLocal, init_db  # noqa: E402
from app.deps import hash_token, new_token  # noqa: E402
from app.models import Event  # noqa: E402
from app.schemas import EventConfig, normalize_config  # noqa: E402

SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,99}$")


def slugify(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "event"


def main(argv=None) -> int:
    for stream in (sys.stdout, sys.stderr):  # кириллица в консоли Windows
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    ap =argparse.ArgumentParser(description="Создать событие SmartMeet по заявке")
    ap.add_argument("name", help="название события")
    ap.add_argument("--slug", help="адрес /e/<slug> (латиница, цифры, дефисы)")
    ap.add_argument("--scenario", default="conference", choices=["hackathon", "jobfair", "conference"])
    ap.add_argument("--tagline", help="подзаголовок до 140 символов")
    ap.add_argument("--web-url", default=settings.web_url, help="адрес веб-клиента для ссылок")
    a = ap.parse_args(argv)

    name = a.name.strip()
    if not name:
        ap.error("пустое название")
    slug = (a.slug or slugify(name)).lower()
    if not SLUG_RE.match(slug):
        ap.error("slug: латиница, цифры, дефисы и _")

    init_db()
    with SessionLocal() as db:
        if db.scalar(select(Event.id).where(Event.slug == slug)):
            if a.slug:
                print(f"Адрес /e/{slug} уже занят — выберите другой --slug", file=sys.stderr)
                return 1
            slug = f"{slug}-{secrets.token_hex(3)}"
        cfg = EventConfig(scenario=a.scenario, tagline=a.tagline)
        token = new_token()
        db.add(Event(slug=slug, name=name, config=normalize_config(cfg).model_dump(), admin_token_hash=hash_token(token)))
        db.commit()

    web = a.web_url.rstrip("/")
    print(f"Событие создано: {name}  (/e/{slug}, сценарий {a.scenario})")
    print(f"Участникам:     {web}/e/{slug}")
    print(f"Организатору:   {web}/e/{slug}/admin#token={token}")
    print("Ссылку организатора отправьте лично: в ней ключ от панели, повторно его не показать.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
