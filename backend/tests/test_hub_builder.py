import uuid

from tests.test_organizer import cfg, mk

PID = str(uuid.uuid4())

BLOCKS = [
    {"id": "h", "type": "hero"},
    {"id": "t1", "type": "text", "body": "Привет!\n\nДобро пожаловать", "align": "center", "title": "О нас"},
    {"id": "v1", "type": "video", "url": "https://youtu.be/dQw4w9WgXcQ", "caption": "Трейлер"},
    {"id": "i1", "type": "image", "photo_id": PID},
    {"id": "i2", "type": "image", "url": "https://x.example/a.jpg", "hidden": True},
    {"id": "b1", "type": "button", "label": "Билеты", "url": "https://x.example/t", "style": "ghost"},
    {"id": "c1", "type": "countdown", "target": "2026-12-14T10:00"},
    {"id": "f1", "type": "faq", "items": [{"q": "Где?", "a": "В Алматы"}]},
    {"id": "p1", "type": "partners", "items": [{"name": "Acme"}, {"name": "Beta", "logo_url": "https://x.example/l.png", "url": "https://beta.example"}]},
    {"id": "g", "type": "gallery"},
    {"id": "cta", "type": "cta", "hidden": True},
]
STYLE = {"bg": "#101820", "bg2": "#203040", "accent2": "#ffaa00", "text": "#ffffff", "card": "solid", "radius": "sm", "font": "serif"}


def put(client, h, **kw):
    return client.put("/events/ev", json={"config": cfg(**kw)}, headers=h)


def setup(client):
    _, h = mk(client, "ev")
    return h


def test_roundtrip(client):
    h = setup(client)
    r = put(client, h, hub_blocks=BLOCKS, hub_style=STYLE)
    assert r.status_code == 200, r.text
    c = client.get("/events/ev/hub").json()["event"]["config"]
    assert [b["id"] for b in c["hub_blocks"]] == [b["id"] for b in BLOCKS]
    assert c["hub_blocks"][1]["align"] == "center" and c["hub_blocks"][4]["hidden"] is True
    assert c["hub_blocks"][5]["style"] == "ghost"
    assert c["hub_style"] == STYLE


def test_none_default(client):
    h = setup(client)
    assert put(client, h).status_code == 200
    c = client.get("/events/ev/hub").json()["event"]["config"]
    assert c["hub_blocks"] is None and c["hub_style"] is None
    put(client, h, hub_blocks=BLOCKS)
    put(client, h, hub_blocks=None)
    assert client.get("/events/ev/hub").json()["event"]["config"]["hub_blocks"] is None


def test_style_defaults(client):
    h = setup(client)
    put(client, h, hub_style={})
    s = client.get("/events/ev/hub").json()["event"]["config"]["hub_style"]
    assert s["card"] == "glass" and s["radius"] == "lg" and s["font"] == "default" and s["bg"] is None


def bad(client, h, blocks=None, style=None):
    kw = {}
    if blocks is not None:
        kw["hub_blocks"] = blocks
    if style is not None:
        kw["hub_style"] = style
    r = put(client, h, **kw)
    assert r.status_code == 422, r.text
    return r


def test_duplicate_ids(client):
    h = setup(client)
    bad(client, h, [{"id": "a", "type": "hero"}, {"id": "a", "type": "gallery"}])


def test_two_heroes(client):
    h = setup(client)
    bad(client, h, [{"id": "a", "type": "hero"}, {"id": "b", "type": "hero"}])


def test_multiple_custom_ok(client):
    h = setup(client)
    r = put(client, h, hub_blocks=[{"id": "a", "type": "text", "body": "x"}, {"id": "b", "type": "text", "body": "y"}])
    assert r.status_code == 200


def test_bad_id_and_type(client):
    h = setup(client)
    bad(client, h, [{"id": "a b", "type": "hero"}])
    bad(client, h, [{"id": "", "type": "hero"}])
    bad(client, h, [{"id": "a", "type": "nope"}])


def test_http_urls(client):
    h = setup(client)
    bad(client, h, [{"id": "v", "type": "video", "url": "http://youtu.be/x"}])
    bad(client, h, [{"id": "b", "type": "button", "label": "x", "url": "http://x.example"}])
    bad(client, h, [{"id": "b", "type": "button", "label": "x", "url": "javascript:alert(1)"}])
    bad(client, h, [{"id": "i", "type": "image", "url": "http://x.example/a.png"}])
    bad(client, h, [{"id": "p", "type": "partners", "items": [{"name": "A", "logo_url": "http://x.example/a.png"}]}])


def test_countdown_format(client):
    h = setup(client)
    for t in ["2026-12-14", "2026-12-14 10:00", "14.12.2026", "2026-13-40T10:00", "2026-12-14T25:00"]:
        bad(client, h, [{"id": "c", "type": "countdown", "target": t}])


def test_bad_hex(client):
    h = setup(client)
    bad(client, h, style={"bg": "red"})
    bad(client, h, style={"text": "#fff"})
    bad(client, h, style={"accent2": "#gggggg"})
    bad(client, h, style={"card": "weird"})


def test_text_limits(client):
    h = setup(client)
    bad(client, h, [{"id": "t", "type": "text", "body": "я" * 4001}])
    bad(client, h, [{"id": "t", "type": "text", "body": ""}])
    assert put(client, h, hub_blocks=[{"id": "t", "type": "text", "body": "я" * 4000}]).status_code == 200


def test_faq_limits(client):
    h = setup(client)
    items = [{"q": f"q{i}", "a": "a"} for i in range(21)]
    bad(client, h, [{"id": "f", "type": "faq", "items": items}])
    bad(client, h, [{"id": "f", "type": "faq", "items": [{"q": "x" * 141, "a": "a"}]}])
    bad(client, h, [{"id": "f", "type": "faq", "items": [{"q": "q", "a": "a" * 1001}]}])
    assert put(client, h, hub_blocks=[{"id": "f", "type": "faq", "items": items[:20]}]).status_code == 200


def test_partners_limits(client):
    h = setup(client)
    items = [{"name": f"n{i}"} for i in range(25)]
    bad(client, h, [{"id": "p", "type": "partners", "items": items}])
    bad(client, h, [{"id": "p", "type": "partners", "items": [{"name": ""}]}])
    bad(client, h, [{"id": "p", "type": "partners", "items": [{"name": "x" * 61}]}])
    assert put(client, h, hub_blocks=[{"id": "p", "type": "partners", "items": items[:24]}]).status_code == 200


def test_image_requires_source(client):
    h = setup(client)
    bad(client, h, [{"id": "i", "type": "image"}])
    bad(client, h, [{"id": "i", "type": "image", "photo_id": "not-a-uuid"}])
    assert put(client, h, hub_blocks=[{"id": "i", "type": "image", "photo_id": PID}]).status_code == 200


def test_max_30_blocks(client):
    h = setup(client)
    many = [{"id": f"t{i}", "type": "text", "body": "x"} for i in range(31)]
    bad(client, h, many)
    assert put(client, h, hub_blocks=many[:30]).status_code == 200


def test_title_too_long_and_button_label(client):
    h = setup(client)
    bad(client, h, [{"id": "t", "type": "text", "body": "x", "title": "x" * 81}])
    bad(client, h, [{"id": "b", "type": "button", "label": "x" * 41, "url": "https://x.example"}])


def test_nulls_from_client_accepted(client):
    """Клиент отправляет явные null для необязательных полей."""
    h = setup(client)
    blocks = [
        {"id": "hero", "type": "hero", "hidden": False, "title": None},
        {"id": "i", "type": "image", "hidden": False, "title": None, "photo_id": None, "url": "https://x.example/a.png", "caption": None},
        {"id": "p", "type": "partners", "hidden": False, "title": None, "items": [{"name": "A", "logo_url": None, "photo_id": None, "url": None}]},
        {"id": "c", "type": "countdown", "target": "2026-12-14T10:00", "label": None},
    ]
    assert put(client, h, hub_blocks=blocks, hub_style={"bg": None, "bg2": None, "accent2": None, "text": None, "card": "glass", "radius": "lg", "font": "default"}).status_code == 200
