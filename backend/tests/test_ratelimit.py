import uuid

from app import ratelimit

from .test_api import join, profile


def test_limiter_unit(monkeypatch):
    ratelimit.reset()
    t = [100.0]
    monkeypatch.setattr(ratelimit.time, "monotonic", lambda: t[0])
    assert all(ratelimit.hit("k", 3, 10) for _ in range(3))
    assert not ratelimit.hit("k", 3, 10)
    assert ratelimit.hit("other", 3, 10)  # ключи независимы
    t[0] += 11  # окно истекло
    assert ratelimit.hit("k", 3, 10)


def test_join_rate_limited(client):
    client.post("/events", json={"name": "E", "slug": "rl"})
    ratelimit.overrides["join"] = (2, 600)
    for _ in range(2):
        assert client.post("/events/rl/participants", json=profile()).status_code == 201
    r = client.post("/events/rl/participants", json=profile())
    assert r.status_code == 429 and r.json()["detail"] == "too many requests"
    assert int(r.headers["Retry-After"]) >= 1


def test_likes_rate_limited(client):
    client.post("/events", json={"name": "E", "slug": "rl2"})
    _, h = join(client, "rl2")
    ratelimit.overrides["likes"] = (2, 60)
    body = {"target_id": str(uuid.uuid4()), "action": "like"}
    for _ in range(2):
        assert client.post("/likes", json=body, headers=h).status_code == 404
    assert client.post("/likes", json=body, headers=h).status_code == 429


def test_create_event_wrong_key_counts(client):
    ratelimit.overrides["create_event"] = (2, 60)
    bad = {"X-Platform-Key": "wrong"}
    for _ in range(2):
        assert client.post("/events", json={"name": "x"}, headers=bad).status_code == 403
    assert client.post("/events", json={"name": "x"}, headers=bad).status_code == 429


def test_cards_rate_limited(client):
    ratelimit.overrides["card"] = (2, 60)
    for _ in range(2):
        assert client.get("/cards/AAAAAA").status_code == 404
    assert client.get("/cards/AAAAAA").status_code == 429


def test_event_full(client):
    r = client.post("/events", json={"name": "E", "slug": "full"})
    admin = {"X-Admin-Token": r.json()["admin_token"]}
    cfg = r.json()["config"]
    cfg["max_participants"] = 2
    assert client.put("/events/full", json={"config": cfg}, headers=admin).status_code == 200
    for _ in range(2):
        assert client.post("/events/full/participants", json=profile()).status_code == 201
    r = client.post("/events/full/participants", json=profile())
    assert r.status_code == 409 and r.json()["detail"] == "event is full"
