"""Настроить вебхук Telegram-бота (из папки backend):

    python -m scripts.set_telegram_webhook https://<api-host>
    python -m scripts.set_telegram_webhook --info

Токен берётся из TELEGRAM_BOT_TOKEN (backend/.env), секрет — из TELEGRAM_WEBHOOK_SECRET. Токен не печатается.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import httpx  # noqa: E402

from app.config import settings  # noqa: E402


def call(method: str, payload: dict | None = None) -> dict:
    try:
        r = httpx.post(f"https://api.telegram.org/bot{settings.telegram_bot_token}/{method}", json=payload or {}, timeout=15)
        return r.json()
    except Exception as exc:  # noqa: BLE001 — не светим токен из URL в тексте ошибки
        return {"ok": False, "error": type(exc).__name__}


def main(argv=None) -> int:
    for stream in (sys.stdout, sys.stderr):  # кириллица в консоли Windows
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Вебхук Telegram-бота SmartMeet")
    ap.add_argument("api_url", nargs="?", help="адрес API, например https://smartmeet-api.onrender.com")
    ap.add_argument("--info", action="store_true", help="только показать getWebhookInfo")
    a = ap.parse_args(argv)
    if not settings.telegram_bot_token:
        print("TELEGRAM_BOT_TOKEN не задан (backend/.env)")
        return 1
    if not a.info:
        if not a.api_url:
            ap.error("укажите адрес API или --info")
        payload = {"url": a.api_url.rstrip("/") + "/telegram/webhook", "allowed_updates": ["message"], "drop_pending_updates": True}
        if settings.telegram_webhook_secret:
            payload["secret_token"] = settings.telegram_webhook_secret
        res = call("setWebhook", payload)
        print("setWebhook:", json.dumps(res, ensure_ascii=False))
        if not res.get("ok"):
            return 1
    print("getWebhookInfo:", json.dumps(call("getWebhookInfo"), ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
