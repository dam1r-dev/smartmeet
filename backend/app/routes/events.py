import re
import secrets

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..db import get_session
from ..deps import hash_token, new_token
from ..models import Event, Participant
from ..schemas import EventCreate, EventOut, JoinOut, ParticipantCreate
from ..service import compute_vectors, contacts_of, event_out, public

router = APIRouter()


def _slugify(name: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return s or "event"


@router.post("/events", response_model=EventOut, status_code=201)
def create_event(body: EventCreate, db: Session = Depends(get_session)):
    explicit = body.slug is not None
    slug = (body.slug or _slugify(body.name)).lower()
    if not explicit and db.scalar(select(Event.id).where(Event.slug == slug)):
        slug = f"{slug}-{secrets.token_hex(3)}"
    if db.scalar(select(Event.id).where(Event.slug == slug)):
        raise HTTPException(409, "slug already exists")
    e = Event(slug=slug, name=body.name.strip())
    db.add(e)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "slug already exists")
    return event_out(db, e)


def _get_event(db: Session, slug: str) -> Event:
    e = db.scalar(select(Event).where(Event.slug == slug.lower()))
    if e is None:
        raise HTTPException(404, "event not found")
    return e


@router.get("/events/{slug}", response_model=EventOut)
def get_event(slug: str, db: Session = Depends(get_session)):
    return event_out(db, _get_event(db, slug))


@router.post("/events/{slug}/participants", response_model=JoinOut, status_code=201)
def join(slug: str, body: ParticipantCreate, db: Session = Depends(get_session)):
    e = _get_event(db, slug)
    o, s, i = compute_vectors(body.offer, body.seek, body.interests, body.role)
    token = new_token()
    p = Participant(
        event_id=e.id, name=body.name.strip(), role=body.role.strip(), offer=body.offer.strip(),
        seek=body.seek.strip(), interests=body.interests, goal=body.goal,
        contacts={k: v for k, v in body.contacts.model_dump().items() if v},
        token_hash=hash_token(token), offer_vec=o, seek_vec=s, interest_vec=i,
    )
    db.add(p)
    db.commit()
    return JoinOut(participant=public(p), contacts=contacts_of(p), token=token)
