"""Меры из аудита безопасности: лимитер, модерация, приватность, заголовки, валидация контактов."""
import uuid

import pytest
from sqlalchemy import text

from app import ratelimit

from .test_api import join, profile
from .test_gallery import png, up as _up, url  # noqa: F401
from .test_organizer import cfg, mk


# ---------- F1: IP клиента за Cloudflare ----------
def test_client_ip_prefers_cf_connecting_ip(client):
    ratelimit.overrides["card"] = (2, 60)
    h = {"CF-Connecting-IP": "203.0.113.7"}
    for i in range(2):  # X-Forwarded-For каждый раз новый — лимит всё равно общий
        assert client.get("/cards/AAAAAA", headers={**h, "X-Forwarded-For": f"10.0.0.{i}"}).status_code == 404
    assert client.get("/cards/AAAAAA", headers={**h, "X-Forwarded-For": "10.0.0.99"}).status_code == 429
    # другой IP клиента — отдельный счётчик
    assert client.get("/cards/AAAAAA", headers={"CF-Connecting-IP": "203.0.113.8"}).status_code == 404


def test_client_ip_true_client_ip_fallback(client):
    ratelimit.overrides["card"] = (1, 60)
    assert client.get("/cards/AAAAAA", headers={"True-Client-IP": "198.51.100.1"}).status_code == 404
    assert client.get("/cards/AAAAAA", headers={"True-Client-IP": "198.51.100.1"}).status_code == 429
    assert client.get("/cards/AAAAAA", headers={"True-Client-IP": "198.51.100.2"}).status_code == 404


# ---------- F2: память лимитера ----------
def test_limiter_keys_removed_after_window(monkeypatch):
    ratelimit.reset()
    t = [100.0]
    monkeypatch.setattr(ratelimit.time, "monotonic", lambda: t[0])
    monkeypatch.setattr(ratelimit, "SWEEP_EVERY", 5)
    for i in range(4):
        ratelimit.hit(f"k{i}", 3, 10)
    assert len(ratelimit._hits) == 4
    t[0] += 11
    ratelimit.hit("fresh", 3, 10)  # 5-е обращение запускает чистку
    assert set(ratelimit._hits) == {"fresh"}


def test_limiter_key_cap(monkeypatch):
    ratelimit.reset()
    monkeypatch.setattr(ratelimit, "MAX_KEYS", 10)
    for i in range(50):
        ratelimit.hit(f"k{i}", 3, 3600)
    assert len(ratelimit._hits) <= 10
    assert "k49" in ratelimit._hits  # новые ключи вытесняют самые старые


def test_token_rule_keys_on_hash(client):
    ratelimit.reset()
    _, h = join(client, _mk(client, "tk"))
    client.get("/me", headers=h)
    keys = [k for k in ratelimit._hits if k.startswith("me_get:")]
    assert keys and h["X-Participant-Token"] not in keys[0] and len(keys[0].split(":", 1)[1]) == 16


def _mk(client, slug):
    client.post("/events", json={"name": "E", "slug": slug})
    return slug


# ---------- F3: удаление участника организатором ----------
def test_admin_deletes_participant(client):
    _, h = mk(client, "del")
    a, ha = join(client, "del", name="A")
    b, hb = join(client, "del", name="B")
    client.post("/likes", json={"target_id": b, "action": "like"}, headers=ha)
    client.post("/likes", json={"target_id": a, "action": "like"}, headers=hb)
    assert len(client.get("/matches", headers=hb).json()) == 1
    assert client.delete(f"/events/del/participants/{a}", headers=h).status_code == 204
    assert client.get("/matches", headers=hb).json() == []
    assert client.get("/me", headers=ha).status_code == 401  # токен удалённого больше не работает
    assert [x["name"] for x in client.get("/events/del/admin", headers=h).json()["participants"]] == ["B"]
    assert client.delete(f"/events/del/participants/{a}", headers=h).status_code == 404


def test_delete_participant_authz(client, test_engine):
    _, h1 = mk(client, "d1")
    _, h2 = mk(client, "d2")
    a, ha = join(client, "d1", name="A")
    assert client.delete(f"/events/d1/participants/{a}", headers=h2).status_code == 403  # админ чужого события
    assert client.delete(f"/events/d1/participants/{a}", headers=ha).status_code == 401  # токен участника не годится
    assert client.delete(f"/events/d1/participants/{a}").status_code == 401
    c, _ = join(client, "d2", name="C")
    assert client.delete(f"/events/d1/participants/{c}", headers=h1).status_code == 404  # участник другого события
    with test_engine.connect() as conn:
        assert conn.scalar(text("SELECT count(*) FROM participants")) == 2


def test_delete_participant_removes_dependents(client, test_engine):
    _, h = mk(client, "dd")
    client.put("/events/dd/map", json={"zones": [{"id": "main", "name": "Зал", "x": 10, "y": 10}]}, headers=h)
    a, ha = join(client, "dd", name="A")
    b, hb = join(client, "dd", name="B")
    client.post("/me/checkin", json={"zone_id": "main"}, headers=ha)
    client.post("/likes", json={"target_id": a, "action": "like"}, headers=hb)
    assert client.delete(f"/events/dd/participants/{a}", headers=h).status_code == 204
    with test_engine.connect() as conn:
        assert conn.scalar(text("SELECT count(*) FROM likes")) == 0
        assert conn.scalar(text("SELECT count(*) FROM checkins")) == 0


# ---------- F4/F5: приватность карты и списка ----------
def test_map_respects_public_participants(client):
    _, h = mk(client, "pv")
    join(client, "pv", name="Аня")
    assert len(client.get("/events/pv/map").json()["nodes"]) == 1
    client.put("/events/pv", json={"config": cfg(modules={"public_participants": False})}, headers=h)
    j = client.get("/events/pv/map").json()
    assert j["nodes"] == [] and j["edges"] == [] and j["total"] == 1


def test_hub_excludes_hidden_participants(client):
    _, h = mk(client, "hv")
    join(client, "hv", name="Аня")
    b, hb = join(client, "hv", name="Борис")
    assert client.post("/me/map-visibility", json={"visible": False}, headers=hb).status_code == 200
    j = client.get("/events/hv/hub").json()
    assert [p["name"] for p in j["participants"]] == ["Аня"] and j["participants_count"] == 2
    assert [n["name"] for n in client.get("/events/hv/map").json()["nodes"]] == ["Аня"]


def test_disabled_map_has_no_nodes(client):
    _, h = mk(client, "dm")
    join(client, "dm", name="Аня")
    assert client.put("/events/dm/map", json={"enabled": False}, headers=h).status_code == 200
    j = client.get("/events/dm/map").json()
    assert j["enabled"] is False and j["nodes"] == [] and j["edges"] == []


# ---------- F6: уведомление о мэтче один раз ----------
def test_notify_only_on_new_like(client, test_engine, monkeypatch):
    from app import telegram

    mk(client, "nt")
    a, ha = join(client, "nt", name="A")
    b, hb = join(client, "nt", name="B")
    with test_engine.begin() as c:
        c.execute(text("UPDATE participants SET tg_chat_id=777 WHERE id=:i"), {"i": a})
    calls = []
    monkeypatch.setattr(telegram, "notify_match", lambda *args, **kw: calls.append(args))
    client.post("/likes", json={"target_id": b, "action": "like"}, headers=ha)
    assert client.post("/likes", json={"target_id": a, "action": "like"}, headers=hb).json()["matched"] is True
    assert len(calls) == 1
    for _ in range(2):  # повторные лайки не шлют уведомление
        assert client.post("/likes", json={"target_id": a, "action": "like"}, headers=hb).json()["matched"] is True
    assert len(calls) == 1
    client.post("/likes", json={"target_id": a, "action": "skip"}, headers=hb)
    client.post("/likes", json={"target_id": a, "action": "like"}, headers=hb)  # skip -> like
    assert len(calls) == 2


# ---------- F9: лимит размера тела ----------
def test_body_limit_content_length(client):
    mk(client, "bl")
    r = client.post("/events/bl/participants", content=b"x" * (4 * 1024 * 1024 + 10),
                    headers={"Content-Type": "application/json"})
    assert r.status_code == 413
    ok = client.post("/events/bl/participants", content=b"x" * (3 * 1024 * 1024), headers={"Content-Type": "application/json"})
    assert ok.status_code == 422  # легальный размер доходит до валидации


def test_body_limit_streamed(client):
    mk(client, "bs")

    def chunks():
        for _ in range(70):
            yield b"x" * 65536  # ~4.4 МБ без Content-Length

    r = client.post("/events/bs/participants", content=chunks(), headers={"Content-Type": "application/json"})
    assert r.status_code == 413


def test_plan_upload_still_fits(client):
    _, h = mk(client, "pl")
    from .test_gallery import png

    r = client.put("/events/pl/map/plan", json={"data_url": url(png())}, headers=h)
    assert r.status_code == 200


# ---------- F10: нелатиница в ключе платформы ----------
def test_platform_key_non_ascii_is_403(client):
    r = client.post("/events", json={"name": "x"}, headers={"X-Platform-Key": "ключ".encode()})
    assert r.status_code == 403


# ---------- F12: заголовки безопасности ----------
def test_security_headers(client):
    r = client.get("/health")
    assert r.headers["x-content-type-options"] == "nosniff" and r.headers["x-frame-options"] == "DENY"
    assert r.headers["referrer-policy"] == "no-referrer" and "max-age=31536000" in r.headers["strict-transport-security"]
    assert r.headers["content-security-policy"] == "default-src 'none'; frame-ancestors 'none'"
    assert "cross-origin-resource-policy" not in r.headers or r.headers["cross-origin-resource-policy"] == "cross-origin"


def test_security_headers_on_image(client):
    _, h = mk(client, "ih")
    ph = client.post("/events/ih/photos", json={"data_url": url(png())}, headers=h).json()
    r = client.get(ph["url"])
    assert r.status_code == 200
    assert r.headers["cross-origin-resource-policy"] == "cross-origin" and r.headers["x-content-type-options"] == "nosniff"
    assert "content-security-policy" not in r.headers


# ---------- F15: формат контактов ----------
@pytest.mark.parametrize("contacts", [
    {"email": "not-an-email"}, {"email": "a b@c.kz"}, {"linkedin": "https://evil.example/in/x"},
    {"linkedin": "javascript:alert(1)"}, {"github": "a b"}, {"github": "<script>"}, {"telegram": "@a b"}, {"telegram": "@x<y>"},
])
def test_contacts_invalid_422(client, contacts):
    mk(client, "ct")
    assert client.post("/events/ct/participants", json=profile(contacts=contacts)).status_code == 422


@pytest.mark.parametrize("contacts", [
    {"email": "a@b.kz"}, {"linkedin": "https://www.linkedin.com/in/ivan"}, {"linkedin": "linkedin.com/in/ivan"},
    {"github": "octo-cat"}, {"github": "https://github.com/octo-cat"}, {"telegram": "@ivan_1"}, {"telegram": "https://t.me/ivan"},
    {"telegram": "@аня"},
])
def test_contacts_valid(client, contacts):
    mk(client, "cv")
    assert client.post("/events/cv/participants", json=profile(contacts=contacts)).status_code == 201


# ---------- F18: документация API выключена ----------
def test_docs_disabled(client):
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(path).status_code == 404
