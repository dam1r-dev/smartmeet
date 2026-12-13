from datetime import datetime, timedelta, timezone

from sqlalchemy import text

from tests.test_api import join
from tests.test_gallery import png, up as _up, url  # noqa: F401
from tests.test_organizer import mk

ZONES = [
    {"id": "main", "name": "Главный зал", "emoji": "🎤", "x": 30, "y": 40, "color": "#2f8cff"},
    {"id": "expo", "name": "Экспо", "x": 70.5, "y": 60},
]


def setup(client, slug="mp"):
    _, h = mk(client, slug)
    r = client.put(f"/events/{slug}/map", json={"zones": ZONES}, headers=h)
    assert r.status_code == 200, r.text
    return h


def mutual(client, a, ha, b, hb):
    client.post("/likes", json={"target_id": b, "action": "like"}, headers=ha)
    client.post("/likes", json={"target_id": a, "action": "like"}, headers=hb)


def test_empty_map_defaults(client):
    mk(client, "mp")
    j = client.get("/events/mp/map").json()
    assert j["enabled"] is True and j["zones"] == [] and j["nodes"] == [] and j["plan_url"] is None
    assert client.get("/events/nope/map").status_code == 404


def test_public_shape_has_no_contacts(client):
    setup(client)
    a, ha = join(client, "mp", name="Аня")
    j = client.get("/events/mp/map").json()
    assert set(j) >= {"enabled", "plan_url", "zones", "nodes", "edges", "counts", "updated_at"}
    n = j["nodes"][0]
    assert set(n) == {"id", "name", "role", "avatar_url", "zone_id", "card_code"}
    assert n["zone_id"] is None and n["avatar_url"] is None
    body = client.get("/events/mp/map").text
    assert "contacts" not in body and "token" not in body and "@аня" not in body


def test_edges_only_for_mutual_likes(client):
    h = setup(client)
    a, ha = join(client, "mp", name="A")
    b, hb = join(client, "mp", name="B")
    c, hc = join(client, "mp", name="C")
    client.post("/likes", json={"target_id": b, "action": "like"}, headers=ha)  # односторонний
    assert client.get("/events/mp/map").json()["edges"] == []
    client.post("/likes", json={"target_id": a, "action": "like"}, headers=hb)
    edges = client.get("/events/mp/map").json()["edges"]
    assert len(edges) == 1 and {edges[0]["a"], edges[0]["b"]} == {a, b}
    # skip не считается
    client.post("/likes", json={"target_id": c, "action": "like"}, headers=ha)
    client.post("/likes", json={"target_id": a, "action": "skip"}, headers=hc)
    assert len(client.get("/events/mp/map").json()["edges"]) == 1
    # организатор может скрыть мэтчи
    client.put("/events/mp/map", json={"show_matches": False}, headers=h)
    assert client.get("/events/mp/map").json()["edges"] == []


def test_checkin_validation_and_counts(client):
    setup(client)
    a, ha = join(client, "mp", name="A")
    assert client.post("/me/checkin", json={"zone_id": "main"}).status_code == 401
    assert client.post("/me/checkin", json={"zone_id": "nope"}, headers=ha).status_code == 422
    assert client.post("/me/checkin", json={"zone_id": "main"}, headers=ha).status_code == 200
    j = client.get("/events/mp/map").json()
    assert j["counts"] == {"main": 1, "expo": 0}
    assert j["nodes"][0]["zone_id"] == "main"
    assert client.get("/me/map-state", headers=ha).json() == {"zone_id": "main", "visible": True}
    client.post("/me/checkin", json={"zone_id": "expo"}, headers=ha)
    assert client.get("/events/mp/map").json()["counts"] == {"main": 0, "expo": 1}
    client.post("/me/checkin", json={"zone_id": None}, headers=ha)
    assert client.get("/events/mp/map").json()["nodes"][0]["zone_id"] is None


def test_checkin_expires_after_3_hours(client, test_engine):
    setup(client)
    a, ha = join(client, "mp", name="A")
    client.post("/me/checkin", json={"zone_id": "main"}, headers=ha)
    old = datetime.now(timezone.utc) - timedelta(hours=3, minutes=1)
    with test_engine.begin() as c:
        c.execute(text("UPDATE checkins SET updated_at = :t"), {"t": old})
    j = client.get("/events/mp/map").json()
    assert j["nodes"][0]["zone_id"] is None and j["counts"]["main"] == 0
    assert client.get("/me/map-state", headers=ha).json()["zone_id"] is None


def test_removed_zone_drops_checkins(client):
    h = setup(client)
    a, ha = join(client, "mp", name="A")
    client.post("/me/checkin", json={"zone_id": "expo"}, headers=ha)
    client.put("/events/mp/map", json={"zones": [ZONES[0]]}, headers=h)
    assert client.get("/events/mp/map").json()["nodes"][0]["zone_id"] is None


def test_admin_auth_and_zone_validation(client):
    _, h = mk(client, "mp")
    assert client.put("/events/mp/map", json={"zones": ZONES}).status_code == 401
    assert client.put("/events/mp/map", json={"zones": ZONES}, headers={"X-Admin-Token": "x"}).status_code == 403
    assert client.put("/events/mp/map/plan", json={"data_url": url(png())}).status_code == 401
    assert client.delete("/events/mp/map/plan").status_code == 401
    assert client.get("/events/mp/activity/top").status_code == 401
    bad = [
        [{"id": "A B", "name": "x", "x": 1, "y": 1}],
        [{"id": "ok", "name": "", "x": 1, "y": 1}],
        [{"id": "ok", "name": "x", "x": 101, "y": 1}],
        [{"id": "ok", "name": "x", "x": 1, "y": 1, "color": "red"}],
        [{"id": "ok", "name": "x", "x": 1, "y": 1}, {"id": "ok", "name": "y", "x": 2, "y": 2}],
        [{"id": f"z{i}", "name": "x", "x": 1, "y": 1} for i in range(21)],
    ]
    for z in bad:
        assert client.put("/events/mp/map", json={"zones": z}, headers=h).status_code == 422, z
    assert client.put("/events/mp/map", json={"enabled": False}, headers=h).json()["enabled"] is False


def test_disabled_map_blocks_checkin(client):
    h = setup(client)
    a, ha = join(client, "mp", name="A")
    client.put("/events/mp/map", json={"enabled": False}, headers=h)
    assert client.post("/me/checkin", json={"zone_id": "main"}, headers=ha).status_code == 409


def test_plan_upload_magic_bytes_and_serving(client):
    _, h = mk(client, "mp")
    put = lambda d: client.put("/events/mp/map/plan", json={"data_url": d}, headers=h)  # noqa: E731
    assert put(url(b"not an image at all")).status_code == 415
    assert put(url(png(), "image/jpeg")).status_code == 415  # тип не совпадает с содержимым
    assert put(url(png(), "image/gif")).status_code == 415
    assert put("garbage").status_code == 422
    assert put(url(png() + b"\0" * 2_100_000)).status_code == 413
    r = put(url(png(4, 3)))
    assert r.status_code == 200 and r.json()["plan_url"].startswith("/events/mp/map/plan?v=")
    got = client.get(r.json()["plan_url"])
    assert got.status_code == 200 and got.headers["content-type"] == "image/png"
    assert "max-age" in got.headers["cache-control"] and got.content[:4] == b"\x89PNG"
    assert client.delete("/events/mp/map/plan", headers=h).status_code == 204
    assert client.get("/events/mp/map/plan").status_code == 404
    assert client.get("/events/mp/map").json()["plan_url"] is None


def test_opt_out_hides_node_and_edges(client):
    setup(client)
    a, ha = join(client, "mp", name="A")
    b, hb = join(client, "mp", name="B")
    mutual(client, a, ha, b, hb)
    assert len(client.get("/events/mp/map").json()["edges"]) == 1
    assert client.post("/me/map-visibility", json={"visible": False}, headers=ha).json()["visible"] is False
    j = client.get("/events/mp/map").json()
    assert [n["name"] for n in j["nodes"]] == ["B"] and j["edges"] == []
    client.post("/me/map-visibility", json={"visible": True}, headers=ha)
    assert len(client.get("/events/mp/map").json()["nodes"]) == 2


def test_activity_and_top(client):
    h = setup(client)
    a, ha = join(client, "mp", name="A")
    b, hb = join(client, "mp", name="B")
    base = client.get("/me/activity", headers=ha).json()
    assert 0 <= base["score"] <= 100 and base["total"] == 2
    mutual(client, a, ha, b, hb)
    client.post("/me/checkin", json={"zone_id": "main"}, headers=ha)
    j = client.get("/me/activity", headers=ha).json()
    assert j["score"] > base["score"] and j["rank"] == 1
    assert sum(r["points"] for r in j["breakdown"]) == j["score"]
    assert client.get("/me/activity", headers=hb).json()["rank"] == 2
    top = client.get("/events/mp/activity/top", headers=h).json()
    assert [t["name"] for t in top] == ["A", "B"] and top[0]["score"] >= top[1]["score"]
    assert client.get("/me/activity").status_code == 401


def test_checkin_counter_only_on_change(client):
    setup(client)
    a, ha = join(client, "mp", name="A")
    for _ in range(4):
        client.post("/me/checkin", json={"zone_id": "main"}, headers=ha)
    rows = {r["label"]: r for r in client.get("/me/activity", headers=ha).json()["breakdown"]}
    assert rows["Отметки «Я здесь»"]["value"] == "1"


def test_hub_map_block_accepted(client):
    _, h = mk(client, "mp")
    cfg = {"scenario": "conference", "hub_blocks": [{"id": "hero", "type": "hero"}, {"id": "cta", "type": "cta"}, {"id": "map", "type": "map"}]}
    r = client.put("/events/mp", json={"config": cfg}, headers=h)
    assert r.status_code == 200, r.text
    assert [b["type"] for b in r.json()["config"]["hub_blocks"]] == ["hero", "cta", "map"]
    cfg["hub_blocks"].append({"id": "map2", "type": "map"})
    assert client.put("/events/mp", json={"config": cfg}, headers=h).status_code == 422


def test_watermark_set_trim_and_clear(client):
    h = setup(client)
    assert client.get("/events/mp/map").json()["watermark"] is None
    r = client.put("/events/mp/map", json={"watermark": "  TECHNOPARK   EXPO 2026 "}, headers=h)
    assert r.status_code == 200 and r.json()["watermark"] == "TECHNOPARK EXPO 2026"
    assert client.get("/events/mp/map").json()["watermark"] == "TECHNOPARK EXPO 2026"
    # другие правки надпись не трогают
    client.put("/events/mp/map", json={"show_matches": False}, headers=h)
    assert client.get("/events/mp/map").json()["watermark"] == "TECHNOPARK EXPO 2026"
    assert client.put("/events/mp/map", json={"watermark": "x" * 61}, headers=h).status_code == 422
    assert client.put("/events/mp/map", json={"watermark": "hack"}).status_code in (401, 403)
    client.put("/events/mp/map", json={"watermark": ""}, headers=h)
    assert client.get("/events/mp/map").json()["watermark"] is None
