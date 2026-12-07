import hashlib
import secrets

from fastapi import Depends, Header, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import get_session
from .models import Participant


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def new_token() -> str:
    return secrets.token_urlsafe(32)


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
