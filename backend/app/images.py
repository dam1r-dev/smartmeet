"""Проверка загружаемых картинок по сигнатуре (magic bytes) и чтение размеров без внешних зависимостей."""
import base64
import binascii
import re
import struct
from typing import Optional

ALLOWED = {"image/jpeg", "image/png", "image/webp"}
_DATA_URL = re.compile(r"^data:(image/[a-z+.-]+);base64,", re.I)


def sniff(data: bytes) -> Optional[str]:
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def decode_data_url(data_url: str) -> tuple[Optional[str], bytes]:
    """(заявленный тип, байты). ValueError при неверном формате."""
    m = _DATA_URL.match(data_url)
    if not m:
        raise ValueError("data_url must be data:image/...;base64,...")
    try:
        raw = base64.b64decode(data_url[m.end():], validate=True)
    except (binascii.Error, ValueError):
        raise ValueError("invalid base64")
    return m.group(1).lower(), raw


def dimensions(data: bytes, ctype: str) -> tuple[Optional[int], Optional[int]]:
    """Ширина и высота; (None, None), если не удалось разобрать."""
    try:
        if ctype == "image/png" and len(data) >= 24:
            return struct.unpack(">II", data[16:24])
        if ctype == "image/jpeg":
            i = 2
            while i + 9 < len(data):
                if data[i] != 0xFF:
                    i += 1
                    continue
                marker = data[i + 1]
                if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
                    i += 2
                    continue
                seglen = struct.unpack(">H", data[i + 2:i + 4])[0]
                if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
                    h, w = struct.unpack(">HH", data[i + 5:i + 9])
                    return w, h
                i += 2 + seglen
        if ctype == "image/webp" and len(data) >= 30:
            kind = data[12:16]
            if kind == b"VP8 ":
                w, h = struct.unpack("<HH", data[26:30])
                return w & 0x3FFF, h & 0x3FFF
            if kind == b"VP8L":
                b = struct.unpack("<I", data[21:25])[0]
                return (b & 0x3FFF) + 1, ((b >> 14) & 0x3FFF) + 1
            if kind == b"VP8X":
                return (int.from_bytes(data[24:27], "little") + 1, int.from_bytes(data[27:30], "little") + 1)
    except (struct.error, IndexError):
        pass
    return None, None
