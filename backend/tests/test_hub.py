from tests.test_api import join, profile
from tests.test_organizer import cfg, mk

PROGRAM = [
    {"time": "10:00", "title": "Открытие", "speaker": "Алия", "note": "Главный зал"},
    {"time": "11:00", "title": "Воркшоп"},
]


def test_hub_basic_no_secrets(client):
    _, h = mk(client, "ev")
    client.put("/events/ev", json={"config": cfg(date_text="14 декабря", place="Алматы", program=PROGRAM)}, headers=h)
    join(client, "ev", name="Аня")
    r = client.get("/events/ev/hub")
    assert r.status_code == 200
    j = r.json()
    assert j["event"]["slug"] == "ev" and j["participants_count"] == 1
    c = j["event"]["config"]
    assert c["date_text"] == "14 декабря" and c["place"] == "Алматы" and [x["title"] for x in c["program"]] == ["Открытие", "Воркшоп"]
    p = j["participants"][0]
    assert p["name"] == "Аня" and p["card_code"]
    assert set(p) == {"name", "role", "interests", "card_code", "avatar_url", "goal", "goal_text", "level"}  # без контактов
    assert "@" not in r.text and "contacts" not in r.text and "token" not in r.text


def test_hub_hide_participants(client):
    _, h = mk(client, "ev")
    join(client, "ev", name="Аня")
    client.put("/events/ev", json={"config": cfg(modules={"public_participants": False})}, headers=h)
    j = client.get("/events/ev/hub").json()
    assert j["participants"] is None and j["participants_count"] == 1


def test_hub_materials(client):
    _, h = mk(client, "ev")
    client.post("/events/ev/materials", json={"kind": "photo", "title": "Фото", "url": "https://x.example/a.jpg"}, headers=h)
    j = client.get("/events/ev/hub").json()
    assert [m["title"] for m in j["materials"]] == ["Фото"] and j["materials"][0]["kind"] == "photo"
    client.put("/events/ev", json={"config": cfg(modules={"materials": False})}, headers=h)
    assert client.get("/events/ev/hub").json()["materials"] == []


def test_hub_newest_first(client):
    mk(client, "ev")
    join(client, "ev", name="Первый")
    join(client, "ev", name="Второй")
    names = [p["name"] for p in client.get("/events/ev/hub").json()["participants"]]
    assert names == ["Второй", "Первый"]


def test_hub_404(client):
    assert client.get("/events/nope/hub").status_code == 404


def test_admin_roundtrip_program(client):
    _, h = mk(client, "ev")
    body = cfg(date_text="14 декабря 2026", place="Narxoz", program=PROGRAM)
    assert client.put("/events/ev", json={"config": body}, headers=h).status_code == 200
    c = client.get("/events/ev/admin", headers=h).json()["event"]["config"]
    assert c["date_text"] == "14 декабря 2026" and c["place"] == "Narxoz"
    assert c["program"][0] == {"time": "10:00", "title": "Открытие", "speaker": "Алия", "note": "Главный зал"}
    assert c["program"][1]["speaker"] is None
    assert c["modules"]["public_participants"] is True


def test_program_validation(client):
    _, h = mk(client, "ev")
    bad = cfg(program=[{"time": "1", "title": ""}])
    assert client.put("/events/ev", json={"config": bad}, headers=h).status_code == 422
    many = cfg(program=[{"time": "1", "title": "x"}] * 41)
    assert client.put("/events/ev", json={"config": many}, headers=h).status_code == 422


def test_old_config_loads(client):
    mk(client, "ev")
    c = client.get("/events/ev").json()["config"]
    assert c["program"] == [] and c["date_text"] is None and c["place"] is None


def test_hub_new_fields_defaults(client):
    mk(client, "ev")
    j = client.get("/events/ev/hub").json()
    c = j["event"]["config"]
    assert j["photos"] == [] and c["winners"] == [] and c["media_url"] is None and c["event_date"] is None
