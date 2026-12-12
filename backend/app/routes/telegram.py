import secrets

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import telegram as tg
from ..config import settings
from ..db import get_session
from ..models import Event, Participant
from ..ratelimit import rate_limit

router = APIRouter()

INTRO = "Я бот SmartMeet: пришлю уведомление, когда у вас случится взаимный мэтч на мероприятии. Подключиться можно из ленты события."
SITE_URL = "https://dam1r-dev.github.io/smartmeet/"


@router.post("/telegram/webhook", dependencies=[Depends(rate_limit("tg_webhook", 600, 60))])
async def webhook(
    request: Request,
    db: Session = Depends(get_session),
    x_telegram_bot_api_secret_token: str | None = Header(default=None),
):
    if not tg.enabled():
        raise HTTPException(404, "not found")
    secret = settings.telegram_webhook_secret
    if not secret:
        # бот включён, но секрет не задан — вебхук мог бы принимать подделки; не обрабатываем
        raise HTTPException(503, "webhook secret is not configured")
    if not secrets.compare_digest((x_telegram_bot_api_secret_token or "").encode("utf-8", "replace"), secret.encode()):
        raise HTTPException(403, "forbidden")
    try:
        update = await request.json()
    except Exception:  # noqa: BLE001
        return {"ok": True}
    msg = update.get("message") if isinstance(update, dict) else None
    if not isinstance(msg, dict):
        return {"ok": True}
    text = msg.get("text")
    chat = msg.get("chat")
    if not isinstance(text, str) or not isinstance(chat, dict) or not isinstance(chat.get("id"), int):
        return {"ok": True}
    parts = text.split()
    if not parts or parts[0].split("@")[0] != "/start":
        return {"ok": True}
    chat_id = chat["id"]
    code = parts[1] if len(parts) > 1 else ""
    if not code:
        tg.send_message(chat_id, INTRO, "Открыть SmartMeet", SITE_URL)
        return {"ok": True}
    p = db.scalar(select(Participant).where(Participant.tg_link_code == code[:24]))
    if p is None:
        tg.send_message(chat_id, "Ссылка устарела. Откройте SmartMeet и нажмите «Подключить Telegram» ещё раз.")
        return {"ok": True}
    p.tg_chat_id = chat_id
    p.tg_link_code = secrets.token_urlsafe(12)  # одноразовая ссылка: старая больше не привяжет чужой чат
    db.commit()
    ev = db.get(Event, p.event_id)
    tg.send_message(chat_id, f"Готово! Уведомления о мэтчах на «{tg.html.escape(ev.name)}» будут приходить сюда.",
                    "Открыть ленту", f"{settings.web_url}/e/{ev.slug}/feed")
    return {"ok": True}
