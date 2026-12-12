from tests.test_api import join, profile


def mk(client, slug="org"):
    r = client.post("/events", json={"name": "Org", "slug": slug})
    assert r.status_code == 201, r.text
    return r.json()["admin_token"], {"X-Admin-Token": r.json()["admin_token"]}


def cfg(**kw):
    d = {"scenario": "conference"}
    d.update(kw)
    return d


def test_create_returns_admin_token_and_default_config(client):
    r = client.post("/events", json={"name": "Org", "slug": "org"})
    j = r.json()
    assert len(j["admin_token"]) > 20
    assert j["config"]["theme"] == "minimal" and j["config"]["weights"]["mutual"] == 0.55
    got = client.get("/events/org").json()
    assert "admin_token" not in got and got["config"]["accent"] == "#2f8cff"


def test_admin_auth(client):
    _, h = mk(client)
    assert client.get("/events/org/admin").status_code == 401
    assert client.get("/events/org/admin", headers={"X-Admin-Token": "nope"}).status_code == 403
    assert client.put("/events/org", json={"config": cfg()}).status_code == 401
    assert client.post("/events/org/preview", json={"config": cfg()}, headers={"X-Admin-Token": "x"}).status_code == 403
    r = client.get("/events/org/admin", headers=h)
    assert r.status_code == 200 and r.json()["stats"] == {"participants": 0, "likes": 0, "matches": 0}


def test_admin_stats(client):
    _, h = mk(client)
    a, ha = join(client, "org", name="A")
    b, hb = join(client, "org", name="B")
    c, hc = join(client, "org", name="C")
    client.post("/likes", json={"target_id": b, "action": "like"}, headers=ha)
    client.post("/likes", json={"target_id": a, "action": "like"}, headers=hb)
    client.post("/likes", json={"target_id": c, "action": "like"}, headers=ha)
    j = client.get("/events/org/admin", headers=h).json()
    assert j["stats"] == {"participants": 3, "likes": 3, "matches": 1}
    assert [p["name"] for p in j["participants"]] == ["A", "B", "C"]


def test_put_presets_and_custom_normalization(client):
    _, h = mk(client)
    r = client.put("/events/org", json={"name": "New", "config": cfg(scenario="hackathon", weights={"mutual": 1, "interest": 1, "goal": 1})}, headers=h)
    assert r.status_code == 200 and r.json()["name"] == "New"
    assert r.json()["config"]["weights"] == {"mutual": 0.5, "interest": 0.15, "goal": 0.35}
    r = client.put("/events/org", json={"config": cfg(scenario="custom", weights={"mutual": 0.5, "interest": 0.25, "goal": 0.25})}, headers=h)
    assert r.json()["config"]["weights"] == {"mutual": 0.5, "interest": 0.25, "goal": 0.25}
    r = client.put("/events/org", json={"config": cfg(scenario="custom", weights={"mutual": 1, "interest": 1, "goal": 0})}, headers=h)
    assert r.json()["config"]["weights"] == {"mutual": 0.5, "interest": 0.5, "goal": 0.0}
    assert client.get("/events/org").json()["config"]["weights"]["interest"] == 0.5
    bad = client.put("/events/org", json={"config": cfg(scenario="custom", weights={"mutual": 0, "interest": 0, "goal": 0})}, headers=h)
    assert bad.status_code == 422


def test_invalid_config_422(client):
    _, h = mk(client)
    f = {"id": "a", "label": "A", "type": "text"}
    for bad in [
        cfg(accent="red"),
        cfg(fields=[f, f]),
        cfg(goals=[]),
        cfg(goals=["team", "team"]),
        cfg(goals=["nope"]),
        cfg(logo="http://x/y.png"),
        cfg(tagline="x" * 141),
        cfg(fields=[{"id": "Bad", "label": "A", "type": "text"}]),
        cfg(fields=[{"id": "s", "label": "S", "type": "select", "options": []}]),
        cfg(fields=[{"id": "t", "label": "T", "type": "text", "options": ["x"]}]),
        cfg(weights={"mutual": 2, "interest": 0, "goal": 0}),
    ]:
        assert client.put("/events/org", json={"config": bad}, headers=h).status_code == 422, bad
    ok = cfg(logo="data:image/png;base64,AAAA", tagline="hi", theme="glass", accent="#AABBCC")
    assert client.put("/events/org", json={"config": ok}, headers=h).status_code == 200


def test_join_validates_answers_and_goal(client):
    _, h = mk(client)
    fields = [{"id": "track", "label": "Трек", "type": "select", "options": ["AI", "Open"], "required": True, "allow_other": False},
              {"id": "note", "label": "Заметка", "type": "text"}]
    client.put("/events/org", json={"config": cfg(fields=fields, goals=["team", "job"])}, headers=h)
    url = "/events/org/participants"
    assert client.post(url, json=profile(answers={})).status_code == 422                       # нет required
    assert client.post(url, json=profile(answers={"track": ""})).status_code == 422
    assert client.post(url, json=profile(answers={"track": "Bad"})).status_code == 422          # не из options
    assert client.post(url, json=profile(answers={"track": "AI", "zzz": "1"})).status_code == 422  # лишний ключ
    assert client.post(url, json=profile(answers={"track": "AI", "note": "x" * 201})).status_code == 422
    assert client.post(url, json=profile(answers={"track": "AI"}, goal="mentor")).status_code == 422
    r = client.post(url, json=profile(answers={"track": "AI", "note": "ok"}))
    assert r.status_code == 201 and r.json()["participant"]["answers"] == {"track": "AI", "note": "ok"}


def _people(client):
    # A ищет ML, B даёт ML; C ищет ML, D даёт ML; goal-совместимость различается
    join(client, "org", name="A", offer="React frontend интерфейсы", seek="нужен ML инженер модели данные", goal="team")
    join(client, "org", name="B", offer="ML модели нейросети данные", seek="нужен фронтенд React интерфейсы", goal="job", interests=["AI"])
    join(client, "org", name="C", offer="бухгалтерия налоги отчётность", seek="нужен юрист", goal="team", interests=["AI"])
    join(client, "org", name="D", offer="кулинария рецепты", seek="нужен повар", goal="team", interests=["кино"])


def test_preview_breakdown_and_weights(client):
    _, h = mk(client)
    r = client.post("/events/org/preview", json={"config": cfg()}, headers=h)
    assert r.status_code == 200 and r.json() == {"viewer": None, "recommendations": []}
    _people(client)
    full = lambda w: client.post("/events/org/preview", json={"config": cfg(scenario="custom", weights=w), "limit": 3}, headers=h).json()
    m = full({"mutual": 1, "interest": 0, "goal": 0})
    g = full({"mutual": 0, "interest": 0, "goal": 1})
    assert m["viewer"]["name"] == "A"
    rec = m["recommendations"][0]
    assert set(rec["breakdown"]) == {"mutual", "interest", "goal"}
    assert rec["participant"]["name"] == "B"
    # score = взвешенная сумма компонент
    assert abs(rec["score"] - rec["breakdown"]["mutual"]) < 1e-3
    scores_m = {x["participant"]["name"]: x["score"] for x in m["recommendations"]}
    scores_g = {x["participant"]["name"]: x["score"] for x in g["recommendations"]}
    assert scores_m != scores_g
    assert all(abs(x["score"] - x["breakdown"]["goal"]) < 1e-3 for x in g["recommendations"])


def test_preview_participant_id(client):
    _, h = mk(client)
    _people(client)
    pid = client.get("/events/org/admin", headers=h).json()["participants"][1]["id"]
    r = client.post("/events/org/preview", json={"config": cfg(), "participant_id": pid}, headers=h).json()
    assert r["viewer"]["name"] == "B"
    bad = client.post("/events/org/preview", json={"config": cfg(), "participant_id": "00000000-0000-0000-0000-000000000000"}, headers=h)
    assert bad.status_code == 404


def test_recommendations_breakdown_and_event_weights(client):
    _, h = mk(client)
    _people(client)
    pid = client.get("/events/org/admin", headers=h).json()["participants"][0]["id"]
    # токен A: войдём заново нельзя, поэтому создаём вторым событием проверку через join в org
    r = client.post("/events/org/participants", json=profile(name="E", offer="React frontend", seek="нужен ML инженер"))
    tok = {"X-Participant-Token": r.json()["token"]}
    base = client.get("/recommendations?limit=5", headers=tok).json()
    assert base and set(base[0]["breakdown"]) == {"mutual", "interest", "goal"}
    client.put("/events/org", json={"config": cfg(scenario="custom", weights={"mutual": 0, "interest": 0, "goal": 1})}, headers=h)
    after = client.get("/recommendations?limit=5", headers=tok).json()
    assert all(abs(x["score"] - x["breakdown"]["goal"]) < 1e-3 for x in after)
    assert [x["score"] for x in base] != [x["score"] for x in after]
    assert pid
