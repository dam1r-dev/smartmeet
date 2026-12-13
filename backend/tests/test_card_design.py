from tests.test_organizer import cfg, mk

FULL = {
    "material": "holo", "base": "#0d1b3a", "text_color": "#ffeedd",
    "image": "data:image/jpeg;base64,/9j/AAAA", "image_opacity": 0.4,
    "title": "AI Hackathon", "subtitle": "Almaty · 14.12", "font": "serif", "layout": "centered",
}
DEFAULT = {
    "material": "metal", "base": "#1b2a45", "text_color": "#ffffff", "image": None,
    "image_opacity": 1.0, "title": None, "subtitle": None, "font": "unbounded", "layout": "classic",
}


def test_defaults_present(client):
    mk(client)
    assert client.get("/events/org").json()["config"]["card_design"] == DEFAULT


def test_put_roundtrip(client):
    _, h = mk(client)
    r = client.put("/events/org", json={"config": cfg(card_design=FULL)}, headers=h)
    assert r.status_code == 200 and r.json()["config"]["card_design"] == FULL
    assert client.get("/events/org").json()["config"]["card_design"] == FULL


def test_old_config_loads_defaults():
    from app.schemas import load_config
    assert load_config({"accent": "#112233"}).card_design.model_dump() == DEFAULT


def test_invalid_card_design_422(client):
    _, h = mk(client)
    for bad in [
        {"base": "red"},
        {"text_color": "#fff"},
        {"material": "wood"},
        {"image": "data:image/jpeg;base64," + "A" * 600_000},
        {"image": "https://x.test/a.png"},
        {"image": "data:image/svg+xml;base64,AAAA"},
        {"image_opacity": 1.5},
        {"title": ""},
        {"title": "x" * 41},
        {"subtitle": "x" * 61},
        {"font": "comic"},
        {"layout": "wide"},
    ]:
        r = client.put("/events/org", json={"config": cfg(card_design={**FULL, **bad})}, headers=h)
        assert r.status_code == 422, bad


def test_image_layout_accepted(client):
    """«Своя картинка»: готовый макет организатора без текста поверх."""
    from app.schemas import CardDesign

    assert CardDesign(layout="image").layout == "image"
