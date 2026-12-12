from sqlalchemy import select, text
from sqlalchemy.orm import sessionmaker

from app.models import Event, Like, Material, Participant
from scripts.clear_participants import main
from tests.test_api import join


def _setup(client):
    r = client.post("/events", json={"name": "Old", "slug": "cl"})
    assert r.status_code == 201
    a, ha = join(client, "cl", name="Аня")
    b, hb = join(client, "cl", name="Борис")
    client.post("/likes", json={"target_id": b, "action": "like"}, headers=ha)
    client.post("/likes", json={"target_id": a, "action": "like"}, headers=hb)
    return {"X-Admin-Token": r.json()["admin_token"]}


def test_clear_all(client, test_engine):
    adm = _setup(client)
    client.post("/events/cl/materials", json={"kind": "link", "title": "M", "url": "https://x.kz"}, headers=adm)
    S = sessionmaker(bind=test_engine, expire_on_commit=False)
    assert main(["--slug", "cl", "--yes", "--name", "New", "--tagline", "Tag"], session_factory=S) == 0
    with S() as db:
        assert db.scalar(select(Participant.id)) is None
        assert db.scalar(select(Like.id)) is None
        assert db.scalar(select(Material.id)) is not None
        ev = db.scalar(select(Event).where(Event.slug == "cl"))
        assert ev.name == "New" and ev.config["tagline"] == "Tag" and ev.config["theme"]


def test_bots_only_and_missing(client, test_engine):
    _setup(client)
    S = sessionmaker(bind=test_engine, expire_on_commit=False)
    with S() as db:
        p = db.scalar(select(Participant).where(Participant.name == "Борис"))
        p.is_bot = True
        db.commit()
    assert main(["--slug", "cl", "--bots-only", "--yes"], session_factory=S) == 0
    with S() as db:
        assert [x.name for x in db.scalars(select(Participant))] == ["Аня"]
    assert main(["--slug", "nope", "--yes"], session_factory=S) == 1


def test_confirmation_prompt(client, test_engine, monkeypatch):
    _setup(client)
    S = sessionmaker(bind=test_engine, expire_on_commit=False)
    monkeypatch.setattr("builtins.input", lambda _: "wrong")
    assert main(["--slug", "cl"], session_factory=S) == 1
    with S() as db:
        assert len(list(db.scalars(select(Participant)))) == 2
    monkeypatch.setattr("builtins.input", lambda _: "cl")
    assert main(["--slug", "cl"], session_factory=S) == 0
    with S() as db:
        assert db.scalar(select(Participant.id)) is None
