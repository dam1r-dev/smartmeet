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


def start(client, text, chat_id=555, headers=HOOK):
    return client.post("/telegram/webhook", json={"message": {"text": text, "chat": {"id": chat_id}}}, headers=headers)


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
