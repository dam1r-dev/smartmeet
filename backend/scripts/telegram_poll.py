"""Локальный режим бота: забирает сообщения у Telegram и пересылает их в локальный API.

Нужен для проверки на ноутбуке, когда у API нет публичного адреса (из папки backend):

    python -m scripts.telegram_poll                     # API на http://localhost:8000
    python -m scripts.telegram_poll --api http://localhost:8000 --force

Telegram не отдаёт сообщения через getUpdates, пока у бота стоит вебхук. Флаг --force снимает
вебхук (например, Render). После проверки верните его: python -m scripts.set_telegram_webhook <api-host>
Токен не печатается. Остановка: Ctrl+C.
"""
import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import httpx  # noqa: E402

from app.config import settings  # noqa: E402


def tg(method: str, payload: dict | None = None, timeout: float = 15) -> dict:
    try:
        r = httpx.post(f"https://api.telegram.org/bot{settings.telegram_bot_token}/{method}", json=payload or {}, timeout=timeout)
        return r.json()
    except Exception as exc:  # noqa: BLE001 — не светим токен из URL
        return {"ok": False, "description": type(exc).__name__}


def main(argv=None) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Локальный поллинг Telegram-бота SmartMeet")
    ap.add_argument("--api", default="http://localhost:8000", help="адрес локального API")
    ap.add_argument("--force", action="store_true", help="снять вебхук, если он установлен")
    a = ap.parse_args(argv)
    if not settings.telegram_bot_token or not settings.telegram_bot_username:
        print("Заполните TELEGRAM_BOT_TOKEN и TELEGRAM_BOT_USERNAME в backend/.env")
        return 1

    info = tg("getWebhookInfo").get("result") or {}
    if info.get("url"):
        if not a.force:
            print(f"У бота стоит вебхук: {info['url']}\nЗапустите с --force, чтобы снять его на время проверки.")
            return 1
        tg("deleteWebhook")
        print("Вебхук снят. Не забудьте вернуть его после проверки.")

    headers = {"X-Telegram-Bot-Api-Secret-Token": settings.telegram_webhook_secret} if settings.telegram_webhook_secret else {}
    target = a.api.rstrip("/") + "/telegram/webhook"
    print(f"Бот @{settings.telegram_bot_username} слушает сообщения → {target}. Ctrl+C для остановки.")
    offset = 0
    while True:
        try:
            res = tg("getUpdates", {"offset": offset, "timeout": 25, "allowed_updates": ["message"]}, timeout=35)
            if not res.get("ok"):
                print("getUpdates:", res.get("description"))
                time.sleep(3)
                continue
            for upd in res["result"]:
                offset = upd["update_id"] + 1
                try:
                    r = httpx.post(target, json=upd, headers=headers, timeout=10)
                    text = (upd.get("message") or {}).get("text", "")
                    print(f"→ {text[:40]!r}: HTTP {r.status_code}")
                except httpx.HTTPError as exc:
                    print("API недоступен:", type(exc).__name__)
        except KeyboardInterrupt:
            print("\nОстановлено.")
            return 0


if __name__ == "__main__":
    raise SystemExit(main())
