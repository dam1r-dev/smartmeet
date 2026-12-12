import hashlib
import secrets

from fastapi import Depends, Header, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .db import get_session
from .models import Event, Participant


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8", "replace")).hexdigest()


def new_token() -> str:
    return secrets.token_urlsafe(32)


def platform_key(x_platform_key: str | None = Header(default=None)) -> None:
    """Создание событий — только по ключу платформы. Пустой PLATFORM_KEY закрывает создание полностью."""
    key = settings.platform_key
    if not key or not x_platform_key or not secrets.compare_digest(x_platform_key.encode("utf-8", "replace"), key.encode("utf-8")):
        raise HTTPException(403, "event creation is by application only")


def current_participant(
    x_participant_token: str | None = Header(default=None),
    db: Session = Depends(get_session),
) -> Participant:
    if not x_participant_token:
        raise HTTPException(401, "invalid token")
    p = db.scalar(select(Participant).where(Participant.token_hash == hash_token(x_participant_token)))
    if p is None:
        raise HTTPException(401, "invalid token")
    return p


def admin_event(
    slug: str,
    x_admin_token: str | None = Header(default=None),
    db: Session = Depends(get_session),
) -> Event:
    """Событие по slug, если предъявлен верный X-Admin-Token (401 нет заголовка, 403 неверный)."""
    if not x_admin_token:
        raise HTTPException(401, "admin token required")
    e = db.scalar(select(Event).where(Event.slug == slug.lower()))
    if e is None:
        raise HTTPException(404, "event not found")
    if not e.admin_token_hash or not secrets.compare_digest(e.admin_token_hash.encode(), hash_token(x_admin_token).encode()):
        raise HTTPException(403, "invalid admin token")
    return e
