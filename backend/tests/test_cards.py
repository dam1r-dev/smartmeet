import uuid

from app.cardcode import ALPHABET
from app.schemas import EventConfig, load_config
from tests.test_api import join, profile
from tests.test_organizer import cfg, mk


def mkjoin(client, slug="ev", **kw):
    r = client.post(f"/events/{slug}/participants", json=profile(**kw))
    assert r.status_code == 201, r.text
    j = r.json()
    return j["participant"]["id"], {"X-Participant-Token": j["token"]}, j["card_code"]


def test_code_generated_on_join_and_me(client):
    mk(client, "ev")
    r = client.post("/events/ev/participants", json=profile("A"))
    code = r.json()["card_code"]
    assert len(code) == 8 and set(code) <= set(ALPHABET)
    assert "card_code" not in r.json()["participant"]
    me = client.get("/me", headers={"X-Participant-Token": r.json()["token"]}).json()
    assert me["card_code"] == code


def test_codes_unique(client):
    mk(client, "ev")
    codes = {mkjoin(client, name=f"P{i}")[2] for i in range(8)}
    assert len(codes) == 8


def test_card_404(client):
    assert client.get("/cards/ZZZZZZZZ").status_code == 404


def test_card_case_insensitive_anonymous(client):
    mk(client, "ev")
    pid, _, code = mkjoin(client, name="A")
    r = client.get(f"/cards/{code.lower()}")
    assert r.status_code == 200
    j = r.json()
    assert j["code"] == code and j["relation"] == "anonymous" and j["contacts"] is None
    assert j["participant"]["id"] == pid and j["materials"] == [] and j["matches"] == []
    assert j["event"]["slug"] == "ev" and j["event"]["config"]["phase"] == "live"


def test_relations_and_contacts(client):
    mk(client, "ev")
    a, ha, ca = mkjoin(client, name="A")
    b, hb, cb = mkjoin(client, name="B")
    # self
    j = client.get(f"/cards/{ca}", headers=ha).json()
    assert j["relation"] == "self" and j["contacts"]["telegram"] == "@a" and j["matches"] == []
    # none
    j = client.get(f"/cards/{ca}", headers=hb).json()
    assert j["relation"] == "none" and j["contacts"] is None
    # liked
    client.post("/likes", json={"target_id": a, "action": "like"}, headers=hb)
    j = client.get(f"/cards/{ca}", headers=hb).json()
    assert j["relation"] == "liked" and j["contacts"] is None
    # owner sees B as 'none' (A has not liked B)
    assert client.get(f"/cards/{cb}", headers=ha).json()["relation"] == "none"
    # matched
    client.post("/likes", json={"target_id": b, "action": "like"}, headers=ha)
    j = client.get(f"/cards/{ca}", headers=hb).json()
    assert j["relation"] == "matched" and j["contacts"]["telegram"] == "@a"
    assert j["matches"] == []
    j = client.get(f"/cards/{ca}", headers=ha).json()
    assert j["relation"] == "self" and [m["participant"]["id"] for m in j["matches"]] == [b]
    assert j["matches"][0]["contacts"]["telegram"] == "@b"


def test_skip_is_not_liked(client):
    mk(client, "ev")
    a, _, ca = mkjoin(client, name="A")
    _, hb, _ = mkjoin(client, name="B")
    client.post("/likes", json={"target_id": a, "action": "skip"}, headers=hb)
    assert client.get(f"/cards/{ca}", headers=hb).json()["relation"] == "none"


def test_invalid_token_and_other_event_are_anonymous(client):
    mk(client, "ev")
    mk(client, "other")
    _, _, ca = mkjoin(client, name="A")
    _, ho, _ = mkjoin(client, "other", name="O")
    for h in ({"X-Participant-Token": "garbage"}, ho):
        r = client.get(f"/cards/{ca}", headers=h)
        assert r.status_code == 200 and r.json()["relation"] == "anonymous" and r.json()["contacts"] is None


def test_materials_hidden_when_live_shown_when_finished(client):
    _, h = mk(client, "ev")
    _, _, ca = mkjoin(client, name="A")
    client.post("/events/ev/materials", json={"kind": "photo", "title": "Album", "url": "https://photos.google.com/x"}, headers=h)
    assert client.get(f"/cards/{ca}").json()["materials"] == []
    r = client.put("/events/ev", json={"config": cfg(phase="finished")}, headers=h)
    assert r.status_code == 200 and r.json()["config"]["phase"] == "finished"
    j = client.get(f"/cards/{ca}").json()
    assert [m["title"] for m in j["materials"]] == ["Album"]
    assert set(j["materials"][0]) == {"id", "kind", "title", "url", "created_at"}
    assert j["event"]["config"]["phase"] == "finished"


def test_materials_crud_auth(client):
    _, h = mk(client, "ev")
    _, h2 = mk(client, "other")
    body = {"kind": "video", "title": "Rec", "url": "https://youtube.com/watch?v=1"}
    assert client.get("/events/ev/materials").status_code == 401
    assert client.post("/events/ev/materials", json=body).status_code == 401
    assert client.post("/events/ev/materials", json=body, headers={"X-Admin-Token": "bad"}).status_code == 403
    assert client.post("/events/ev/materials", json=body, headers=h2).status_code == 403
    r = client.post("/events/ev/materials", json=body, headers=h)
    assert r.status_code == 201 and r.json()["kind"] == "video"
    mid = r.json()["id"]
    r2 = client.post("/events/ev/materials", json={**body, "title": "Newer"}, headers=h)
    assert [m["title"] for m in client.get("/events/ev/materials", headers=h).json()] == ["Newer", "Rec"]
    assert client.get("/events/other/materials", headers=h2).json() == []
    assert client.delete(f"/events/ev/materials/{mid}").status_code == 401
    # чужое событие: 404
    assert client.delete(f"/events/other/materials/{mid}", headers=h2).status_code == 404
    assert client.delete(f"/events/ev/materials/{uuid.uuid4()}", headers=h).status_code == 404
    assert client.delete(f"/events/ev/materials/{mid}", headers=h).status_code == 204
    assert [m["id"] for m in client.get("/events/ev/materials", headers=h).json()] == [r2.json()["id"]]


def test_material_validation(client):
    _, h = mk(client, "ev")
    ok = {"kind": "link", "title": "T", "url": "https://example.com"}
    for bad in (
        {**ok, "url": "http://example.com"},
        {**ok, "url": "javascript:alert(1)"},
        {**ok, "url": "https://"},
        {**ok, "url": "https://x.com/" + "a" * 1000},
        {**ok, "kind": "pdf"},
        {**ok, "title": ""},
        {**ok, "title": "x" * 121},
    ):
        assert client.post("/events/ev/materials", json=bad, headers=h).status_code == 422, bad
    assert client.post("/events/ev/materials", json=ok, headers=h).status_code == 201


def test_materials_limit_50(client):
    _, h = mk(client, "ev")
    ok = {"kind": "link", "title": "T", "url": "https://example.com"}
    for _ in range(50):
        assert client.post("/events/ev/materials", json=ok, headers=h).status_code == 201
    assert client.post("/events/ev/materials", json=ok, headers=h).status_code == 422


def test_admin_cards_list(client):
    _, h = mk(client, "ev")
    _, h2 = mk(client, "other")
    _, _, c1 = mkjoin(client, name="A", role="Dev")
    _, _, c2 = mkjoin(client, name="B")
    mkjoin(client, "other", name="X")
    assert client.get("/events/ev/cards").status_code == 401
    assert client.get("/events/ev/cards", headers=h2).status_code == 403
    rows = client.get("/events/ev/cards", headers=h).json()
    assert [(r["name"], r["role"], r["card_code"]) for r in rows] == [("A", "Dev", c1), ("B", "Dev", c2)]
    assert set(rows[0]) == {"participant_id", "name", "role", "card_code"}


def test_config_phase_certificate_defaults_and_validation(client):
    c = EventConfig()
    assert c.phase == "live" and c.certificate.enabled and c.certificate.title == "Сертификат участника"
    assert c.certificate.signer == "Оргкомитет"
    # старый конфиг без полей
    old = load_config({"theme": "badge", "accent": "#112233"})
    assert old.theme == "badge" and old.phase == "live" and old.certificate.title == "Сертификат участника"
    _, h = mk(client, "ev")
    assert client.get("/events/ev").json()["config"]["certificate"]["enabled"] is True
    good = cfg(phase="finished", certificate={"enabled": False, "title": "Диплом", "signer": ""})
    r = client.put("/events/ev", json={"config": good}, headers=h)
    assert r.status_code == 200
    got = client.get("/events/ev").json()["config"]
    assert got["phase"] == "finished" and got["certificate"] == {"enabled": False, "title": "Диплом", "signer": ""}
    for bad in (cfg(phase="archived"), cfg(certificate={"title": ""}), cfg(certificate={"title": "x" * 81}),
                cfg(certificate={"signer": "x" * 81})):
        assert client.put("/events/ev", json={"config": bad}, headers=h).status_code == 422
