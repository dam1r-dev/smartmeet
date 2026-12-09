"""Простой in-memory rate limiter со скользящим окном (на процесс; прод — один воркер uvicorn)."""
import threading
import time
from collections import deque

from fastapi import Header, HTTPException, Request

_lock = threading.Lock()
_hits: dict[str, deque] = {}
# переопределения лимитов по имени правила (для тестов): name -> (limit, window)
overrides: dict[str, tuple[int, int]] = {}


def hit(key: str, limit: int, window_seconds: float) -> bool:
    """Регистрирует обращение; False, если лимит в окне исчерпан."""
    allowed, _ = _hit(key, limit, window_seconds)
    return allowed


def _hit(key: str, limit: int, window: float) -> tuple[bool, int]:
    now = time.monotonic()
    with _lock:
        q = _hits.setdefault(key, deque())
        while q and q[0] <= now - window:
            q.popleft()
        if len(q) >= limit:
            return False, max(1, int(q[0] + window - now) + 1)
        q.append(now)
        return True, 0


def reset() -> None:
    with _lock:
        _hits.clear()
    overrides.clear()


def client_ip(request: Request) -> str:
    # uvicorn с --proxy-headers уже подставил X-Forwarded-For
    return request.client.host if request.client else "unknown"


def rate_limit(name: str, limit: int, window: int, by: str = "ip"):
    """Зависимость FastAPI: by='ip' — по IP, by='token' — по X-Participant-Token (иначе по IP)."""

    def dep(request: Request, x_participant_token: str | None = Header(default=None)) -> None:
        lim, win = overrides.get(name, (limit, window))
        who = x_participant_token if by == "token" and x_participant_token else client_ip(request)
        ok, retry = _hit(f"{name}:{who}", lim, win)
        if not ok:
            raise HTTPException(429, "too many requests", headers={"Retry-After": str(retry)})

    return dep
