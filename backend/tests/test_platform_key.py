"""Создание событий закрыто ключом платформы (этап 1: события по заявке)."""


def test_create_event_without_key_is_forbidden(client):
    r = client.post("/events", json={"name": "Spam"}, headers={"X-Platform-Key": ""})
    assert r.status_code == 403


def test_create_event_with_wrong_key_is_forbidden(client):
    r = client.post("/events", json={"name": "Spam"}, headers={"X-Platform-Key": "nope"})
    assert r.status_code == 403


def test_create_event_with_key_works(client):
    r = client.post("/events", json={"name": "AI Hack", "slug": "ai-hack"})
    assert r.status_code == 201
    assert r.json()["admin_token"]


def test_empty_platform_key_closes_creation(client, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "platform_key", "")
    r = client.post("/events", json={"name": "AI Hack"})
    assert r.status_code == 403
