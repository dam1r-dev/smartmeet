import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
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
    # БД и отправка в Telegram синхронные — уводим их из event loop, чтобы один вебхук не блокировал весь API
    return await run_in_threadpool(_handle_update, db, update)


PRIVATE_ONLY = "Напишите мне в личные сообщения: в группах бот не подключает анкеты и не выдаёт ссылки входа."


def _handle_update(db: Session, update) -> dict:
    msg = update.get("message") if isinstance(update, dict) else None
    if not isinstance(msg, dict):
        return {"ok": True}
    text = msg.get("text")
    chat = msg.get("chat")
    if not isinstance(text, str) or not isinstance(chat, dict) or not isinstance(chat.get("id"), int):
        return {"ok": True}
    parts = text.split()
    if not parts:
        return {"ok": True}
    cmd = parts[0].split("@")[0]
    chat_id = chat["id"]
    if cmd in ("/login", "/start") and chat.get("type") != "private":
        # ссылка входа даёт полный доступ к анкете — её нельзя отправлять в группу
        tg.send_message(chat_id, PRIVATE_ONLY)
        return {"ok": True}
    if cmd == "/login":
        _send_login_links(db, chat_id, None)
        return {"ok": True}
    if cmd != "/start":
        return {"ok": True}
    code = parts[1] if len(parts) > 1 else ""
    if code == "login" or code.startswith("login_"):
        _send_login_links(db, chat_id, code[len("login_"):].lower() or None)
        return {"ok": True}
    if not code:
        tg.send_message(chat_id, INTRO, "Открыть SmartMeet", SITE_URL)
        return {"ok": True}
    p = db.scalar(select(Participant).where(Participant.tg_link_code == code[:24]))
    if p is None:
        tg.send_message(chat_id, "Ссылка устарела. Откройте SmartMeet и нажмите «Подключить Telegram» ещё раз.")
        return {"ok": True}
    if p.tg_chat_id is not None and p.tg_chat_id != chat_id:
        # привязка к Telegram теперь даёт вход в анкету — чужой чат не может перехватить уже подключённую анкету
        tg.send_message(chat_id, "Эта анкета уже подключена к другому Telegram. Отключите его в ленте "
                                 "(«Отключить» у блока Telegram) и подключите заново.")
        return {"ok": True}
    p.tg_chat_id = chat_id
    p.tg_link_code = secrets.token_urlsafe(12)  # одноразовая ссылка: старая больше не привяжет чужой чат
    db.commit()
    ev = db.get(Event, p.event_id)
    tg.send_message(chat_id, f"Готово! Уведомления о мэтчах на «{tg.html.escape(ev.name)}» будут приходить сюда.",
                    "Открыть ленту", f"{settings.web_url}/e/{ev.slug}/feed")
    return {"ok": True}


LOGIN_TTL = timedelta(minutes=10)
LOGIN_MAX = 5


def _send_login_links(db: Session, chat_id: int, slug: str | None) -> None:
    """Выдать одноразовые ссылки входа всем анкетам, привязанным к этому чату (не более LOGIN_MAX)."""
    q = (select(Participant, Event).join(Event, Event.id == Participant.event_id)
         .where(Participant.tg_chat_id == chat_id).order_by(Participant.created_at.desc()).limit(LOGIN_MAX))
    if slug:
        q = q.where(Event.slug == slug)
    rows = db.execute(q).all()
    if not rows:
        text = ("Этот Telegram не привязан ни к одной анкете. Войти можно только если раньше вы подключили "
                "уведомления в SmartMeet.")
        if slug:
            text += f" Зарегистрируйтесь заново: {settings.web_url}/e/{tg.html.escape(slug)}"
        tg.send_message(chat_id, text)
        return
    for p, ev in rows:
        code = secrets.token_urlsafe(24)
        p.login_code_hash = hashlib.sha256(code.encode()).hexdigest()
        p.login_code_expires = datetime.now(timezone.utc) + LOGIN_TTL
        db.commit()
        url = f"{settings.web_url}/e/{ev.slug}/login#code={code}"
        text = (f"Вход в анкету «{tg.html.escape(p.name)}» на событии «{tg.html.escape(ev.name)}». "
                "Ссылка действует 10 минут и сработает один раз.")
        if not url.startswith("https://"):
            text += f"\n{url}"  # кнопки с http/localhost Telegram отклоняет — отдаём ссылку текстом
        tg.send_message(chat_id, text, "Войти", url)
