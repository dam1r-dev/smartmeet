import uuid


def profile(name="Дамир", **kw):
    d = {"name": name, "role": "Dev", "offer": "React, Next.js, интерфейсы", "seek": "ML-инженера в команду",
         "interests": ["AI", "EdTech"], "goal": "team", "contacts": {"telegram": "@" + name.lower()}}
    d.update(kw)
    return d


def join(client, slug, **kw):
    r = client.post(f"/events/{slug}/participants", json=profile(**kw))
    assert r.status_code == 201, r.text
    j = r.json()
    return j["participant"]["id"], {"X-Participant-Token": j["token"]}


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_event_crud(client):
    r = client.post("/events", json={"name": "KazIT Meetup #5", "slug": "kazit-5"})
    assert r.status_code == 201 and r.json()["participants_count"] == 0
    assert client.post("/events", json={"name": "x", "slug": "kazit-5"}).status_code == 409
    r = client.post("/events", json={"name": "Auto Name"})
    assert r.status_code == 201 and r.json()["slug"] == "auto-name"
    assert client.get("/events/kazit-5").json()["name"] == "KazIT Meetup #5"
    assert client.get("/events/nope").status_code == 404


def test_validation(client):
    client.post("/events", json={"name": "E", "slug": "e1"})
    assert client.post("/events/e1/participants", json=profile(contacts={})).status_code == 422
    assert client.post("/events/e1/participants", json=profile(offer="ab")).status_code == 422
    assert client.post("/events/e1/participants", json=profile(goal="bad")).status_code == 422
    assert client.post("/events/e1/participants", json=profile(interests=["x"] * 11)).status_code == 422
    assert client.post("/events/nope/participants", json=profile()).status_code == 404


def test_auth(client):
    assert client.get("/me").status_code == 401
    r = client.get("/me", headers={"X-Participant-Token": "bad"})
    assert r.status_code == 401 and r.json() == {"detail": "invalid token"}
    assert client.get("/recommendations").status_code == 401
    assert client.post("/likes", json={"target_id": str(uuid.uuid4()), "action": "like"}).status_code == 401
    assert client.get("/matches").status_code == 401


def test_full_flow(client):
    client.post("/events", json={"name": "E", "slug": "flow"})
    a_id, ha = join(client, "flow", name="Alice", offer="ML модели и данные", seek="Фронтенд-разработчика")
    b_id, hb = join(client, "flow", name="Bob", offer="Фронтенд React", seek="ML инженера")
    join(client, "flow", name="Carol", offer="Бухгалтерия", seek="Юриста", goal="job")
    assert client.get("/events/flow").json()["participants_count"] == 3

    me = client.get("/me", headers=ha).json()
    assert me["participant"]["name"] == "Alice" and me["contacts"]["telegram"] == "@alice"
    assert me["event"]["slug"] == "flow"

    recs = client.get("/recommendations?limit=5", headers=ha).json()
    ids = [r["participant"]["id"] for r in recs]
    assert a_id not in ids and b_id in ids and len(recs) == 2
    assert recs[0]["participant"]["id"] == b_id
    for r in recs:
        assert "contacts" not in r["participant"] and "@" not in r["reason"] + r["icebreaker"]
        assert 0 <= r["score"] <= 1 and r["reason"] and r["icebreaker"]
    assert client.get("/recommendations?limit=0", headers=ha).status_code == 422

    assert client.get("/matches", headers=ha).json() == []
    r = client.post("/likes", json={"target_id": b_id, "action": "like"}, headers=ha)
    assert r.json() == {"matched": False}
    assert client.get("/matches", headers=hb).json() == []
    # без взаимности b ещё видит a в рекомендациях без контактов
    r = client.post("/likes", json={"target_id": a_id, "action": "like"}, headers=hb)
    j = r.json()
    assert j["matched"] is True
    assert j["match"]["participant"]["id"] == a_id and j["match"]["contacts"]["telegram"] == "@alice"
    m = client.get("/matches", headers=ha).json()
    assert len(m) == 1 and m[0]["contacts"]["telegram"] == "@bob"
    # после мэтча и лайкнутые исчезли из рекомендаций
    ids = [r["participant"]["id"] for r in client.get("/recommendations", headers=ha).json()]
    assert b_id not in ids
    # skip заменяет like
    r = client.post("/likes", json={"target_id": b_id, "action": "skip"}, headers=ha)
    assert r.json() == {"matched": False}
    assert client.get("/matches", headers=hb).json() == []


def test_matches_newest_first(client):
    client.post("/events", json={"name": "E", "slug": "ord"})
    a, ha = join(client, "ord", name="A")
    b, hb = join(client, "ord", name="B")
    c, hc = join(client, "ord", name="C")
    for tid, h in ((b, hb), (c, hc)):
        client.post("/likes", json={"target_id": a, "action": "like"}, headers=h)
    client.post("/likes", json={"target_id": b, "action": "like"}, headers=ha)
    client.post("/likes", json={"target_id": c, "action": "like"}, headers=ha)
    names = [m["participant"]["name"] for m in client.get("/matches", headers=ha).json()]
    assert names == ["C", "B"]


def test_like_errors(client):
    client.post("/events", json={"name": "E1", "slug": "e-one"})
    client.post("/events", json={"name": "E2", "slug": "e-two"})
    a, ha = join(client, "e-one", name="A")
    b, hb = join(client, "e-two", name="B")
    assert client.post("/likes", json={"target_id": b, "action": "like"}, headers=ha).status_code == 400
    assert client.post("/likes", json={"target_id": a, "action": "like"}, headers=ha).status_code == 400
    assert client.post("/likes", json={"target_id": str(uuid.uuid4()), "action": "like"}, headers=ha).status_code == 404
    assert client.post("/likes", json={"target_id": b, "action": "love"}, headers=ha).status_code == 422
