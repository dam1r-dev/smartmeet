"""Telegram-бот: вебхук привязки и уведомление о мэтче (сеть замокана)."""
import pytest

from .test_api import join

HOOK = {"X-Telegram-Bot-Api-Secret-Token": "sec"}


@pytest.fixture()
def bot(monkeypatch):
    from app import telegram
    from app.config import settings

    monkeypatch.setattr(settings, "telegram_bot_token", "123:TEST")
    monkeypatch.setattr(settings, "telegram_bot_username", "smartmeet_bot")
    monkeypatch.setattr(settings, "telegram_webhook_secret", "sec")
    sent = []
    monkeypatch.setattr(telegram, "send_message", lambda chat_id, text, button_text=None, button_url=None: sent.append((chat_id, text, button_text, button_url)))
    return sent


def start(client, text, chat_id=555, headers=HOOK, chat_type="private"):
    return client.post("/telegram/webhook", json={"message": {"text": text, "chat": {"id": chat_id, "type": chat_type}}},
                       headers=headers)


def link_code(client, h):
    return client.get("/me", headers=h).json()["telegram_link"].split("start=")[1]


def setup(client):
    client.post("/events", json={"name": "Хакатон", "slug": "tg"})
    a_id, ha = join(client, "tg", name="Alice", offer="ML модели и данные", seek="Фронтенд-разработчика")
    b_id, hb = join(client, "tg", name="Bob", offer="Фронтенд React", seek="ML инженера")
    return a_id, ha, b_id, hb


def test_webhook_404_when_disabled(client):
    assert start(client, "/start x").status_code == 404


def test_webhook_wrong_secret(client, bot):
    assert start(client, "/start x", headers={"X-Telegram-Bot-Api-Secret-Token": "bad"}).status_code == 403
    assert start(client, "/start x", headers={}).status_code == 403


def test_start_links_chat(client, bot):
    _, ha, _, _ = setup(client)
    assert client.get("/me", headers=ha).json()["telegram_connected"] is False
    r = start(client, f"/start {link_code(client, ha)}")
    assert r.status_code == 200 and r.json() == {"ok": True}
    assert bot[-1][0] == 555 and "Готово" in bot[-1][1] and bot[-1][3].endswith("/e/tg/feed")
    assert client.get("/me", headers=ha).json()["telegram_connected"] is True


def test_start_unknown_code_and_intro(client, bot):
    assert start(client, "/start nope").status_code == 200
    assert "устарела" in bot[-1][1]
    start(client, "/start")
    assert "бот SmartMeet" in bot[-1][1]
    assert start(client, "hello").json() == {"ok": True}
    assert client.post("/telegram/webhook", json={"foo": 1}, headers=HOOK).json() == {"ok": True}


def test_match_notifies_target_only(client, bot, monkeypatch):
    from app import telegram

    a_id, ha, b_id, hb = setup(client)
    start(client, f"/start {link_code(client, ha)}", chat_id=111)  # Alice подключила бота
    bot.clear()
    calls = []
    monkeypatch.setattr(telegram, "send_message", lambda chat_id, text, button_text=None, button_url=None: calls.append((chat_id, text, button_text, button_url)))
    assert client.post("/likes", json={"target_id": a_id, "action": "like"}, headers=hb).json()["matched"] is False
    assert calls == []
    r = client.post("/likes", json={"target_id": b_id, "action": "like"}, headers=ha).json()
    assert r["matched"] is True and calls == []  # инициатор (Alice) не получает уведомление
    client.post("/likes", json={"target_id": b_id, "action": "skip"}, headers=ha)
    # Bob подключается и лайкает снова: цель — Alice (chat 111)
    start(client, f"/start {link_code(client, hb)}", chat_id=222)
    calls.clear()
    client.post("/likes", json={"target_id": a_id, "action": "like"}, headers=hb)
    assert len(calls) == 0  # Alice уже поставила skip
    client.post("/likes", json={"target_id": b_id, "action": "like"}, headers=ha)
    assert [c[0] for c in calls] == [222]
    assert "Alice" in calls[0][1] and "@alice" in calls[0][1] and calls[0][3].endswith("/e/tg/matches")


def test_no_notify_without_chat(client, bot, monkeypatch):
    from app import telegram

    a_id, ha, b_id, hb = setup(client)
    calls = []
    monkeypatch.setattr(telegram, "send_message", lambda *a, **k: calls.append(a))
    client.post("/likes", json={"target_id": a_id, "action": "like"}, headers=hb)
    assert client.post("/likes", json={"target_id": b_id, "action": "like"}, headers=ha).json()["matched"] is True
    assert calls == []


def test_me_telegram_fields(client, bot, monkeypatch):
    from app.config import settings

    _, ha, _, _ = setup(client)
    me = client.get("/me", headers=ha).json()
    assert me["telegram_link"].startswith("https://t.me/smartmeet_bot?start=") and me["telegram_connected"] is False
    monkeypatch.setattr(settings, "telegram_bot_token", "")
    assert client.get("/me", headers=ha).json()["telegram_link"] is None


def test_webhook_503_without_secret(client, bot, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "telegram_webhook_secret", "")
    assert start(client, "/start x", headers={}).status_code == 503


def test_link_code_rotates_after_bind(client, bot):
    _, ha, _, _ = setup(client)
    old = link_code(client, ha)
    start(client, f"/start {old}", chat_id=111)
    assert client.get("/me", headers=ha).json()["telegram_connected"] is True
    assert link_code(client, ha) != old
    start(client, f"/start {old}", chat_id=999)  # старая ссылка не перепривязывает
    assert "устарела" in bot[-1][1]


def test_telegram_disconnect(client, bot):
    _, ha, _, hb = setup(client)
    old = link_code(client, ha)
    start(client, f"/start {old}", chat_id=111)
    bound = link_code(client, ha)
    assert client.post("/me/telegram/disconnect").status_code == 401
    assert client.post("/me/telegram/disconnect", headers=ha).status_code == 204
    me = client.get("/me", headers=ha).json()
    assert me["telegram_connected"] is False and link_code(client, ha) not in (old, bound)
    start(client, f"/start {bound}", chat_id=222)  # прежняя ссылка мертва
    assert client.get("/me", headers=ha).json()["telegram_connected"] is False


# ---------- вход через Telegram ----------

def login_url(sent):
    """Ссылка входа из последнего сообщения бота: (slug, code)."""
    chat_id, text, btn, url = sent[-1]
    assert "/login#code=" in (url or text)
    u = url or text
    return u.split("/e/")[1].split("/login")[0], u.split("#code=")[1].split()[0]


def exchange(client, slug, code):
    return client.post(f"/events/{slug}/login/telegram", json={"code": code})


def test_start_login_sends_link(client, bot):
    _, ha, _, _ = setup(client)
    start(client, f"/start {link_code(client, ha)}", chat_id=111)
    bot.clear()
    start(client, "/start login_tg", chat_id=111)
    assert len(bot) == 1 and "Вход в анкету «Alice»" in bot[0][1] and bot[0][2] == "Войти"
    slug, code = login_url(bot)
    assert slug == "tg" and len(code) >= 32


def test_login_command_and_plain_start_login(client, bot):
    _, ha, _, _ = setup(client)
    start(client, f"/start {link_code(client, ha)}", chat_id=111)
    for text in ("/login", "/login@smartmeet_bot", "/start login"):
        bot.clear()
        start(client, text, chat_id=111)
        assert len(bot) == 1 and "/e/tg/login#code=" in bot[0][3]


def test_login_unbound_chat(client, bot):
    setup(client)
    start(client, "/start login_tg", chat_id=999)
    assert "не привязан" in bot[-1][1] and "/e/tg" in bot[-1][1] and len(bot) == 1
    start(client, "/login", chat_id=999)
    assert "не привязан" in bot[-1][1] and "/e/" not in bot[-1][1]


def test_login_slug_filters_event(client, bot):
    _, ha, _, _ = setup(client)
    start(client, f"/start {link_code(client, ha)}", chat_id=111)
    bot.clear()
    start(client, "/start login_other", chat_id=111)
    assert "не привязан" in bot[-1][1]


def test_login_exchange_success(client, bot):
    _, ha, _, _ = setup(client)
    start(client, f"/start {link_code(client, ha)}", chat_id=111)
    bot.clear()
    start(client, "/login", chat_id=111)
    slug, code = login_url(bot)
    r = exchange(client, slug, code)
    assert r.status_code == 200
    j = r.json()
    assert j["slug"] == "tg" and j["name"] == "Alice"
    new = {"X-Participant-Token": j["token"]}
    me = client.get("/me", headers=new).json()
    assert me["participant"]["id"] == j["participant_id"]
    assert client.get("/me", headers=ha).status_code == 401  # старое устройство вышло
    assert exchange(client, slug, code).status_code == 400  # одноразовый


def test_login_exchange_expired_and_foreign(client, bot, test_engine):
    from datetime import datetime, timedelta, timezone

    from sqlalchemy import select

    from sqlalchemy.orm import sessionmaker

    from app.models import Participant

    _, ha, _, _ = setup(client)
    client.post("/events", json={"name": "Другое", "slug": "tg2"})
    start(client, f"/start {link_code(client, ha)}", chat_id=111)
    start(client, "/login", chat_id=111)
    _, code = login_url(bot)
    assert exchange(client, "tg2", code).status_code == 400  # код из другого события
    assert exchange(client, "nope", code).status_code == 404
    assert exchange(client, "tg", "wrong").status_code == 400
    with sessionmaker(bind=test_engine)() as s:
        p = s.scalar(select(Participant).where(Participant.name == "Alice"))
        p.login_code_expires = datetime.now(timezone.utc) - timedelta(seconds=1)
        s.commit()
    r = exchange(client, "tg", code)
    assert r.status_code == 400 and "устарела" in r.json()["detail"]
    assert client.get("/me", headers=ha).status_code == 200  # токен не тронут


def test_login_code_validation(client, bot):
    setup(client)
    assert client.post("/events/tg/login/telegram", json={"code": "x" * 65}).status_code == 422
    assert client.post("/events/tg/login/telegram", json={}).status_code == 422


def test_login_deep_link_param(client, bot):
    from app import telegram

    assert telegram.login_link("demo") == "https://t.me/smartmeet_bot?start=login_demo"
    assert telegram.login_link("a" * 58) is not None
    assert telegram.login_link("a" * 59) is None  # login_ + slug > 64
    assert telegram.login_link("bad.slug") is None
    setup(client)
    ev = client.get("/events/tg").json()
    assert ev["telegram_bot"] == "smartmeet_bot"
    _, ha, _, _ = setup_second(client)
    assert client.get("/me", headers=ha).json()["telegram_login_link"].endswith("?start=login_tg")


def setup_second(client):
    a_id, ha = join(client, "tg", name="Carol", offer="Дизайн", seek="Разработчика")
    return a_id, ha, None, None


def test_login_link_hidden_without_bot(client, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "telegram_bot_username", "")
    setup(client)
    assert client.get("/events/tg").json()["telegram_bot"] is None


# ---------- аудит 13.12: привязка = вход, поэтому её нельзя перехватить ----------

def test_bound_profile_cannot_be_rebound_by_other_chat(client, bot):
    _, ha, _, _ = setup(client)
    start(client, f"/start {link_code(client, ha)}", chat_id=111)
    fresh = link_code(client, ha)  # действующая ссылка после привязки (например, со скриншота)
    start(client, f"/start {fresh}", chat_id=999)
    assert "уже подключена" in bot[-1][1]
    bot.clear()
    start(client, "/login", chat_id=999)  # чужой чат не получает вход
    assert "не привязан" in bot[-1][1]
    start(client, f"/start {fresh}", chat_id=111)  # тот же чат может переподключиться
    assert "Готово" in bot[-1][1]


def test_group_chat_gets_no_login_or_bind(client, bot):
    _, ha, _, _ = setup(client)
    start(client, f"/start {link_code(client, ha)}", chat_id=111)
    bot.clear()
    for text in ("/login", "/start login_tg", f"/start {link_code(client, ha)}"):
        start(client, text, chat_id=111, chat_type="group")
        assert "личные сообщения" in bot[-1][1] and bot[-1][3] is None
    assert all("/login#code=" not in (b[3] or "") + b[1] for b in bot)


def test_disconnect_kills_pending_login_code(client, bot):
    _, ha, _, _ = setup(client)
    start(client, f"/start {link_code(client, ha)}", chat_id=111)
    start(client, "/login", chat_id=111)
    slug, code = login_url(bot)
    assert client.post("/me/telegram/disconnect", headers=ha).status_code == 204
    assert exchange(client, slug, code).status_code == 400
    assert client.get("/me", headers=ha).status_code == 200


def test_login_exchange_rotates_link_code(client, bot):
    _, ha, _, _ = setup(client)
    start(client, f"/start {link_code(client, ha)}", chat_id=111)
    old_link = link_code(client, ha)
    start(client, "/login", chat_id=111)
    slug, code = login_url(bot)
    new = {"X-Participant-Token": exchange(client, slug, code).json()["token"]}
    assert link_code(client, new) != old_link


def test_login_rate_limit_allows_crowd_behind_one_ip(client, bot):
    setup(client)
    codes = [exchange(client, "tg", f"wrong{i:02d}").status_code for i in range(30)]
    assert set(codes) == {400}  # 30 человек за одним Wi-Fi не упираются в 429