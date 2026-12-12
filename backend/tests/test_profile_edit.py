from tests.test_api import join, profile


def _event(client, slug="pe"):
    r = client.post("/events", json={"name": "E", "slug": slug})
    assert r.status_code == 201
    return {"X-Admin-Token": r.json()["admin_token"]}


def test_edit_updates_profile(client):
    _event(client)
    _, h = join(client, "pe", name="Аня")
    body = profile("Аня", role="Lead", offer="Python, FastAPI backend", seek="Дизайнера", interests=["Design"],
                   goal="cofounder", contacts={"email": "a@b.kz"})
    r = client.put("/me", json=body, headers=h)
    assert r.status_code == 200, r.text
    me = client.get("/me", headers=h).json()
    assert me["participant"]["offer"] == "Python, FastAPI backend"
    assert me["participant"]["goal"] == "cofounder" and me["participant"]["interests"] == ["Design"]
    assert me["contacts"] == {"email": "a@b.kz"} or me["contacts"].get("email") == "a@b.kz"
    assert me["contacts"].get("telegram") in (None, "")
    assert r.json()["card_code"] == me["card_code"]


def test_edit_validation(client):
    _event(client)
    _, h = join(client, "pe")
    assert client.put("/me", json=profile(contacts={}), headers=h).status_code == 422
    assert client.put("/me", json=profile(goal="bad"), headers=h).status_code == 422


def test_edit_custom_field_enforced(client):
    adm = _event(client, "pf")
    fields = [{"id": "company", "label": "Компания", "type": "text", "required": True}]
    assert client.put("/events/pf", json={"config": {"scenario": "conference", "fields": fields}}, headers=adm).status_code == 200
    r = client.post("/events/pf/participants", json=profile(answers={"company": "Acme"}))
    assert r.status_code == 201
    h = {"X-Participant-Token": r.json()["token"]}
    assert client.put("/me", json=profile(), headers=h).status_code == 422
    assert client.put("/me", json=profile(answers={"company": "Beta", "zzz": "1"}), headers=h).status_code == 422
    assert client.put("/me", json=profile(answers={"company": "Beta"}), headers=h).status_code == 200
    assert client.get("/me", headers=h).json()["participant"]["answers"] == {"company": "Beta"}


def test_edit_keeps_matches_and_recommendations(client):
    _event(client)
    a, ha = join(client, "pe", name="Аня")
    b, hb = join(client, "pe", name="Борис")
    join(client, "pe", name="Вика")
    assert client.post("/likes", json={"target_id": b, "action": "like"}, headers=ha).status_code == 200
    assert client.post("/likes", json={"target_id": a, "action": "like"}, headers=hb).json()["matched"] is True
    r = client.put("/me", json=profile("Аня2", offer="Новый оффер про ML"), headers=ha)
    assert r.status_code == 200
    ms = client.get("/matches", headers=ha).json()
    assert len(ms) == 1 and ms[0]["participant"]["id"] == b
    assert len(client.get("/matches", headers=hb).json()) == 1
    assert client.get("/recommendations", headers=ha).status_code == 200


def test_edit_only_own_profile(client):
    _event(client)
    a, ha = join(client, "pe", name="Аня")
    b, hb = join(client, "pe", name="Борис")
    client.put("/me", json=profile("Борис Новый"), headers=hb)
    assert client.get("/me", headers=ha).json()["participant"]["name"] == "Аня"
    assert client.get("/me", headers=hb).json()["participant"]["name"] == "Борис Новый"


def test_edit_requires_token(client):
    assert client.put("/me", json=profile()).status_code == 401
    assert client.put("/me", json=profile(), headers={"X-Participant-Token": "bad"}).status_code == 401
