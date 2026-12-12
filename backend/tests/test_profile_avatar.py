import base64

from tests.test_api import join, profile

# минимальный валидный PNG 1x1
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")


def du(raw, mime="image/png"):
    return f"data:{mime};base64," + base64.b64encode(raw).decode()


def mk(client):
    client.post("/events", json={"name": "E", "slug": "e1"})


def test_new_fields_roundtrip_and_old_profiles(client):
    mk(client)
    pid, h = join(client, "e1", name="Old")  # без новых полей
    me = client.get("/me", headers=h).json()["participant"]
    assert me["level"] is None and me["skills"] == [] and me["avatar_url"] is None and me["bio"] is None
    r = client.post("/events/e1/participants", json=profile(name="New", level="senior", skills=["Python", "python", " SQL "],
                                                            languages=["RU", "de"], work_format="hybrid", bio="  Привет  "))
    assert r.status_code == 201
    p = r.json()["participant"]
    assert p["level"] == "senior" and p["skills"] == ["Python", "SQL"] and p["languages"] == ["ru", "de"]
    assert p["work_format"] == "hybrid" and p["bio"] == "Привет"
    h2 = {"X-Participant-Token": r.json()["token"]}
    body = profile(name="New", level="lead", skills=["Go"], bio="x" * 280)
    got = client.put("/me", json=body, headers=h2).json()["participant"]
    assert got["level"] == "lead" and got["skills"] == ["Go"] and got["work_format"] is None


def test_new_fields_validation(client):
    mk(client)
    u = "/events/e1/participants"
    assert client.post(u, json=profile(level="god")).status_code == 422
    assert client.post(u, json=profile(skills=["a"] * 13)).status_code == 422
    assert client.post(u, json=profile(skills=["x" * 31])).status_code == 422
    assert client.post(u, json=profile(languages=["a", "b", "c", "d", "e", "f"])).status_code == 422
    assert client.post(u, json=profile(languages=["x" * 21])).status_code == 422
    assert client.post(u, json=profile(work_format="space")).status_code == 422
    assert client.post(u, json=profile(bio="x" * 281)).status_code == 422


def test_recommendation_factors_and_percent(client):
    mk(client)
    _, ha = join(client, "e1", name="A", level="junior", goal="mentee", skills=["Figma"], languages=["ru"], work_format="offline")
    join(client, "e1", name="B", level="senior", goal="mentor", skills=["Python"], languages=["ru"], work_format="offline",
         offer="Менторю по Python", seek="Ищу менти")
    rec = client.get("/recommendations", headers=ha).json()[0]
    keys = [f["key"] for f in rec["factors"]]
    assert {"mutual", "interest", "goal", "skills", "level", "format"} <= set(keys)
    assert rec["percent"] == round(100 * rec["score"]) and 0 <= rec["percent"] <= 100
    assert abs(sum(f["weight"] for f in rec["factors"]) - 1) < 1e-2
    lvl = [f for f in rec["factors"] if f["key"] == "level"][0]
    assert "менторство" in lvl["detail"] and lvl["score"] == 1.0
    assert set(rec["breakdown"]) == {"mutual", "interest", "goal"}


def test_avatar_flow(client):
    mk(client)
    pid, h = join(client, "e1", name="Ava")
    assert client.get(f"/participants/{pid}/avatar").status_code == 404
    assert client.put("/me/avatar", json={"data_url": du(PNG)}).status_code == 401
    r = client.put("/me/avatar", json={"data_url": du(PNG)}, headers=h)
    assert r.status_code == 200 and r.json()["avatar_url"] == f"/participants/{pid}/avatar?v=1"
    g = client.get(f"/participants/{pid}/avatar")
    assert g.status_code == 200 and g.content == PNG and g.headers["content-type"] == "image/png"
    assert "immutable" in g.headers["cache-control"]
    assert client.get("/me", headers=h).json()["participant"]["avatar_url"].endswith("?v=1")
    assert client.put("/me/avatar", json={"data_url": du(PNG)}, headers=h).json()["avatar_url"].endswith("?v=2")
    # профиль в ленте/мэтчах тоже видит URL
    _, hb = join(client, "e1", name="Bob")
    assert any(r["participant"]["avatar_url"] for r in client.get("/recommendations", headers=hb).json())
    assert client.delete("/me/avatar", headers=h).json()["avatar_url"] is None
    assert client.get(f"/participants/{pid}/avatar").status_code == 404


def test_avatar_validation(client):
    mk(client)
    _, h = join(client, "e1", name="Ava")
    put = lambda d: client.put("/me/avatar", json={"data_url": d}, headers=h).status_code
    assert put(du(b"not an image at all", "image/png")) == 415       # magic bytes
    assert put(du(PNG, "image/jpeg")) == 415                         # тип не совпал
    assert put(du(PNG, "image/gif")) == 415
    assert put("data:image/png;base64,@@@") == 422
    assert put(du(PNG + b"\0" * (600 * 1024 + 1))) == 413
