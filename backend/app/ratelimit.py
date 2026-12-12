"""Простой in-memory rate limiter со скользящим окном (на процесс; прод — один воркер uvicorn)."""
import hashlib
import threading
import time
from collections import deque

from fastapi import Header, HTTPException, Request

_lock = threading.Lock()
_hits: dict[str, deque] = {}
# переопределения лимитов по имени правила (для тестов): name -> (limit, window)
overrides: dict[str, tuple[int, int]] = {}


MAX_KEYS = 50_000  # жёсткий потолок числа ключей
SWEEP_EVERY = 1000  # каждые N обращений чистим все ключи
MAX_WINDOW = 3600.0  # самое длинное окно (для чистки ключей, у которых окно неизвестно)
_windows: dict[str, float] = {}
_counter = 0


def hit(key: str, limit: int, window_seconds: float) -> bool:
    """Регистрирует обращение; False, если лимит в окне исчерпан."""
    allowed, _ = _hit(key, limit, window_seconds)
    return allowed


def _sweep(now: float) -> None:
    """Удаляет ключи, у которых все отметки вышли из окна (вызывать под _lock)."""
    for k in list(_hits):
        q = _hits[k]
        w = _windows.get(k, MAX_WINDOW)
        while q and q[0] <= now - w:
            q.popleft()
        if not q:
            del _hits[k]
            _windows.pop(k, None)


def _hit(key: str, limit: int, window: float) -> tuple[bool, int]:
    global _counter
    now = time.monotonic()
    with _lock:
        _counter += 1
        if _counter % SWEEP_EVERY == 0 or (key not in _hits and len(_hits) >= MAX_KEYS):
            _sweep(now)
            while len(_hits) >= MAX_KEYS and key not in _hits:
                oldest = next(iter(_hits))  # dict хранит порядок вставки: самый старый ключ
                del _hits[oldest]
                _windows.pop(oldest, None)
        q = _hits.setdefault(key, deque())
        _windows[key] = window
        while q and q[0] <= now - window:
            q.popleft()
        if len(q) >= limit:
            return False, max(1, int(q[0] + window - now) + 1)
        q.append(now)
        return True, 0


def reset() -> None:
    global _counter
    with _lock:
        _hits.clear()
        _windows.clear()
        _counter = 0
    overrides.clear()


def client_ip(request: Request) -> str:
    # Прод стоит за Cloudflare -> Render, а uvicorn запущен с --proxy-headers --forwarded-allow-ips='*':
    # левый X-Forwarded-For подделывается клиентом. CF-Connecting-IP Cloudflare перезаписывает сам.
    for h in ("cf-connecting-ip", "true-client-ip"):
        v = (request.headers.get(h) or "").strip()
        if v:
            return v[:64]
    return request.client.host if request.client else "unknown"


def rate_limit(name: str, limit: int, window: int, by: str = "ip"):
    """Зависимость FastAPI: by='ip' — по IP, by='token' — по X-Participant-Token (иначе по IP)."""

    def dep(request: Request, x_participant_token: str | None = Header(default=None)) -> None:
        lim, win = overrides.get(name, (limit, window))
        if by == "token" and x_participant_token:
            who = hashlib.sha256(x_participant_token.encode("utf-8", "replace")).hexdigest()[:16]
        else:
            who = client_ip(request)
        ok, retry = _hit(f"{name}:{who}", lim, win)
        if not ok:
            raise HTTPException(429, "too many requests", headers={"Retry-After": str(retry)})

    return dep
