"""Уведомления о мэтчах в Telegram (вебхук-режим, без сторонних SDK)."""
import html
import logging
import re

import httpx

from .config import settings

log = logging.getLogger("smartmeet.telegram")
# httpx на уровне INFO пишет полный URL запроса, а в нём токен бота — глушим до WARNING
logging.getLogger("httpx").setLevel(logging.WARNING)


def enabled() -> bool:
    return bool(settings.telegram_bot_token and settings.telegram_bot_username)


def deep_link(p) -> str | None:
    if not enabled() or not getattr(p, "tg_link_code", None):
        return None
    return f"https://t.me/{settings.telegram_bot_username}?start={p.tg_link_code}"


LOGIN_START_MAX = 64  # лимит Telegram на параметр deep-link /start
_START_RE = re.compile(r"^[A-Za-z0-9_-]+$")


def login_link(slug: str) -> str | None:
    """Deep-link «войти через Telegram»; None, если бот не настроен или slug не влезает в параметр start."""
    if not enabled():
        return None
    param = f"login_{slug}"
    if len(param) > LOGIN_START_MAX or not _START_RE.match(param):
        return None
    return f"https://t.me/{settings.telegram_bot_username}?start={param}"


def send_message(chat_id: int, text: str, button_text: str | None = None, button_url: str | None = None) -> None:
    """Отправить сообщение. Любые ошибки глотаются: уведомление не должно ломать запрос."""
    if not enabled():
        return
    payload: dict = {"chat_id": chat_id, "text": text, "parse_mode": "HTML", "disable_web_page_preview": True}
    # Telegram отклоняет кнопки со ссылкой на localhost/http (BUTTON_URL_INVALID) — тогда шлём без кнопки
    if button_text and button_url and button_url.startswith("https://"):
        payload["reply_markup"] = {"inline_keyboard": [[{"text": button_text, "url": button_url}]]}
    try:
        r = httpx.post(f"https://api.telegram.org/bot{settings.telegram_bot_token}/sendMessage", json=payload, timeout=5)
        if r.status_code >= 400:
            try:
                desc = r.json().get("description", "")
            except ValueError:
                desc = ""
            log.warning("telegram sendMessage: HTTP %s %s", r.status_code, desc)
    except Exception as exc:  # noqa: BLE001 — токен в тексте ошибки не логируем
        log.warning("telegram sendMessage failed: %s", type(exc).__name__)


def _contact_line(kind: str, value: str) -> str:
    v = value.strip()
    e = html.escape
    if kind == "telegram":
        h = v.lstrip("@").removeprefix("https://t.me/").removeprefix("http://t.me/")
        return f"Telegram: @{e(h)}"
    if kind == "github":
        h = v.lstrip("@").removeprefix("https://github.com/").removeprefix("https://www.github.com/")
        return f"GitHub: github.com/{e(h)}"
    if kind == "linkedin":
        return f"LinkedIn: {e(v)}"
    return f"Email: {e(v)}"


def notify_match(chat_id: int, event_name: str, slug: str, name: str, role: str, contacts: dict) -> None:
    """Сообщить получателю о взаимном мэтче: имя и контакты второго участника."""
    who = html.escape(name) + (f" ({html.escape(role)})" if role else "")
    lines = [f"🤝 Взаимный мэтч на «{html.escape(event_name)}»: {who}."]
    filled = [_contact_line(k, contacts[k]) for k in ("telegram", "linkedin", "github", "email") if contacts.get(k)]
    if filled:
        lines.append("Контакты:\n" + "\n".join(filled))
    send_message(chat_id, "\n".join(lines), "Открыть мэтчи", f"{settings.web_url}/e/{slug}/matches")
