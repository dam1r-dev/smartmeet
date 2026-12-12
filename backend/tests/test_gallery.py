import base64
import struct
import zlib

from tests.test_organizer import cfg, mk


def png(w=2, h=2) -> bytes:
    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)

    raw = b"".join(b"\x00" + b"\xff\x00\x00" * w for _ in range(h))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


def jpeg(w=5, h=3) -> bytes:
    # минимальный каркас: SOI + SOF0 + EOI (достаточно для проверки сигнатуры и размеров)
    sof = b"\xff\xc0" + struct.pack(">HBHHB", 11, 8, h, w, 1) + b"\x01\x11\x00"
    return b"\xff\xd8\xff\xe0\x00\x02" + sof + b"\xff\xd9"


def webp() -> bytes:
    return b"RIFF" + struct.pack("<I", 4) + b"WEBP"


def url(data: bytes, mime="image/png") -> str:
    return f"data:{mime};base64," + base64.b64encode(data).decode()


def up(client, h, data=None, mime="image/png", caption=None, slug="ev"):
    body = {"data_url": url(data if data is not None else png(), mime)}
    if caption is not None:
        body["caption"] = caption
    return client.post(f"/events/{slug}/photos", json=body, headers=h)


def test_upload_png_and_jpeg(client):
    _, h = mk(client, "ev")
    r = up(client, h, png(4, 3), caption="  Открытие ")
    assert r.status_code == 201, r.text
    j = r.json()
    assert j["caption"] == "Открытие" and j["width"] == 4 and j["height"] == 3
    assert j["url"] == f"/events/ev/photos/{j['id']}"
    r = up(client, h, jpeg(), "image/jpeg")
    assert r.status_code == 201 and (r.json()["width"], r.json()["height"]) == (5, 3)
    assert up(client, h, webp(), "image/webp").status_code == 201


def test_reject_wrong_magic_and_type(client):
    _, h = mk(client, "ev")
    assert up(client, h, b"GIF89a....", "image/png").status_code == 415
    assert up(client, h, b"<svg></svg>", "image/svg+xml").status_code == 415
    assert up(client, h, png(), "image/jpeg").status_code == 415  # заявлен jpeg, внутри png
    r = client.post("/events/ev/photos", json={"data_url": "data:image/png;base64,@@@"}, headers=h)
    assert r.status_code == 422
    assert client.post("/events/ev/photos", json={"data_url": "hello"}, headers=h).status_code == 422


def test_reject_too_large(client):
    _, h = mk(client, "ev")
    big = png() + b"\x00" * 1_600_000
    assert up(client, h, big).status_code == 413
    ok = png() + b"\x00" * 1_400_000
    assert up(client, h, ok).status_code == 201


def test_limit_12(client):
    _, h = mk(client, "ev")
    for _ in range(12):
        assert up(client, h).status_code == 201
    assert up(client, h).status_code == 409


def test_auth(client):
    _, h = mk(client, "ev")
    body = {"data_url": url(png())}
    assert client.post("/events/ev/photos", json=body).status_code == 401
    assert client.post("/events/ev/photos", json=body, headers={"X-Admin-Token": "wrong"}).status_code == 403
    pid = up(client, h).json()["id"]
    assert client.delete(f"/events/ev/photos/{pid}").status_code == 401
    assert client.delete(f"/events/ev/photos/{pid}", headers={"X-Admin-Token": "x"}).status_code == 403
    assert client.patch(f"/events/ev/photos/{pid}", json={"caption": "x"}).status_code == 401
    _, h2 = mk(client, "other")
    assert client.delete(f"/events/ev/photos/{pid}", headers=h2).status_code == 403


def test_public_get_bytes_and_cache(client):
    _, h = mk(client, "ev")
    data = png(3, 3)
    j = up(client, h, data).json()
    r = client.get(j["url"])
    assert r.status_code == 200 and r.content == data
    assert r.headers["content-type"] == "image/png"
    assert r.headers["cache-control"] == "public, max-age=86400, immutable"
    assert client.get("/events/ev/photos/00000000-0000-0000-0000-000000000000").status_code == 404
    mk(client, "other")
    assert client.get(f"/events/other/photos/{j['id']}").status_code == 404


def test_delete(client):
    _, h = mk(client, "ev")
    pid = up(client, h).json()["id"]
    assert client.delete(f"/events/ev/photos/{pid}", headers=h).status_code == 204
    assert client.get(f"/events/ev/photos/{pid}").status_code == 404
    assert client.delete(f"/events/ev/photos/{pid}", headers=h).status_code == 404
    assert client.get("/events/ev/hub").json()["photos"] == []


def test_patch_caption_and_reorder_in_hub(client):
    _, h = mk(client, "ev")
    ids = [up(client, h, caption=f"c{i}").json()["id"] for i in range(3)]
    order = lambda: [p["id"] for p in client.get("/events/ev/hub").json()["photos"]]
    assert order() == ids
    assert client.patch(f"/events/ev/photos/{ids[2]}", json={"position": 0}, headers=h).status_code == 200
    assert order() == [ids[2], ids[0], ids[1]]
    assert client.patch(f"/events/ev/photos/{ids[2]}", json={"position": 99}, headers=h).status_code == 200
    assert order() == [ids[0], ids[1], ids[2]]
    r = client.patch(f"/events/ev/photos/{ids[0]}", json={"caption": "Новая"}, headers=h)
    assert r.json()["caption"] == "Новая"
    r = client.patch(f"/events/ev/photos/{ids[0]}", json={"caption": ""}, headers=h)
    assert r.json()["caption"] is None
    assert client.patch(f"/events/ev/photos/{ids[0]}", json={"caption": "x" * 141}, headers=h).status_code == 422
    listed = client.get("/events/ev/photos").json()
    assert [p["id"] for p in listed] == ids


def test_photos_not_in_config(client):
    _, h = mk(client, "ev")
    up(client, h)
    assert "photo" not in client.get("/events/ev").text.lower()


def test_event_cascade_ok_after_photos(client):
    _, h = mk(client, "ev")
    up(client, h)
    assert client.get("/events/ev/hub").json()["photos"][0]["url"].startswith("/events/ev/photos/")


def test_media_url_https_only(client):
    _, h = mk(client, "ev")
    put = lambda **kw: client.put("/events/ev", json={"config": cfg(**kw)}, headers=h)
    assert put(media_url="http://drive.example/x").status_code == 422
    assert put(media_url="javascript:alert(1)").status_code == 422
    assert put(media_url="https://").status_code == 422
    assert put(media_url="https://" + "a" * 500).status_code == 422
    assert put(media_url="https://drive.google.com/drive/folders/1", media_label="Все фото").status_code == 200
    c = client.get("/events/ev/hub").json()["event"]["config"]
    assert c["media_url"] == "https://drive.google.com/drive/folders/1" and c["media_label"] == "Все фото"
    assert put(media_url="", media_label="").status_code == 200
    assert client.get("/events/ev").json()["config"]["media_url"] is None
    assert put(media_label="x" * 61).status_code == 422


def test_event_date_format(client):
    _, h = mk(client, "ev")
    put = lambda v: client.put("/events/ev", json={"config": cfg(event_date=v)}, headers=h)
    assert put("14.12.2026").status_code == 422
    assert put("2026-13-40").status_code == 422
    assert put("2026-12-14T10:00").status_code == 422
    assert put("2026-12-14").status_code == 200
    assert client.get("/events/ev/hub").json()["event"]["config"]["event_date"] == "2026-12-14"
    assert put(None).status_code == 200


def test_winners_roundtrip_and_validation(client):
    _, h = mk(client, "ev")
    put = lambda w: client.put("/events/ev", json={"config": cfg(winners=w)}, headers=h)
    w1 = {"place": 1, "team": "Alpha", "project": "Умный бот", "members": "Аня, Борис", "prize": "500 000 ₸"}
    w2 = {"place": 2, "team": "Beta"}
    assert put([w2, w1]).status_code == 200
    got = client.get("/events/ev/hub").json()["event"]["config"]["winners"]
    assert [w["place"] for w in got] == [1, 2]  # отсортированы по месту
    assert got[0] == w1 and got[1]["project"] is None and got[1]["prize"] is None
    assert put([w1, {"place": 1, "team": "Dup"}]).status_code == 422
    assert put([{"place": 4, "team": "X"}]).status_code == 422
    assert put([{"place": 1, "team": ""}]).status_code == 422
    assert put([{"place": 1, "team": "x" * 81}]).status_code == 422
    assert put([{"place": i, "team": "t"} for i in (1, 2, 3)] + [{"place": 3, "team": "t"}]).status_code == 422
    assert put([]).status_code == 200
    assert client.get("/events/ev/hub").json()["event"]["config"]["winners"] == []
