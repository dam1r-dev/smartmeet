import re
import secrets
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..db import get_session
from ..deps import admin_event, hash_token, new_token, platform_key
from ..ratelimit import rate_limit
from ..cardcode import random_code
from ..models import Event, Like, Material, Participant
from ..schemas import (AdminOut, AdminParticipant, AdminStats, CardLink, EventConfig, EventCreate, EventCreated,
                       EventOut, EventUpdate, HubOut, HubParticipant, JoinOut, MaterialIn, MaterialOut, ParticipantCreate, PreviewIn,
                       PreviewOut, normalize_config)
from ..service import (compute_vectors, contacts_of, event_config, event_out, public,
                       recommendations_for)

router = APIRouter()


def _slugify(name: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return s or "event"


@router.post("/events", response_model=EventCreated, status_code=201, dependencies=[Depends(rate_limit("create_event", 10, 60)), Depends(platform_key)])
def create_event(body: EventCreate, db: Session = Depends(get_session)):
    explicit = body.slug is not None
    slug = (body.slug or _slugify(body.name)).lower()
    if not explicit and db.scalar(select(Event.id).where(Event.slug == slug)):
        slug = f"{slug}-{secrets.token_hex(3)}"
    if db.scalar(select(Event.id).where(Event.slug == slug)):
        raise HTTPException(409, "slug already exists")
    token = new_token()
    e = Event(slug=slug, name=body.name.strip(), config=normalize_config(EventConfig()).model_dump(),
              admin_token_hash=hash_token(token))
    db.add(e)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "slug already exists")
    return EventCreated(**event_out(db, e).model_dump(), admin_token=token)


def _get_event(db: Session, slug: str) -> Event:
    e = db.scalar(select(Event).where(Event.slug == slug.lower()))
    if e is None:
        raise HTTPException(404, "event not found")
    return e


@router.get("/events/{slug}", response_model=EventOut)
def get_event(slug: str, db: Session = Depends(get_session)):
    return event_out(db, _get_event(db, slug))


def _validate_answers(cfg: EventConfig, body: ParticipantCreate) -> None:
    if body.goal not in cfg.goals:
        raise HTTPException(422, f"goal '{body.goal}' is not allowed for this event")
    known = {f.id: f for f in cfg.fields}
    extra = sorted(set(body.answers) - set(known))
    if extra:
        raise HTTPException(422, f"unknown answer keys: {', '.join(extra)}")
    for f in cfg.fields:
        v = (body.answers.get(f.id) or "").strip()
        if not v:
            if f.required:
                raise HTTPException(422, f"answer '{f.id}' is required")
            continue
        if f.type == "select" and v not in f.options:
            raise HTTPException(422, f"answer '{f.id}' must be one of: {', '.join(f.options)}")
        if f.type == "text" and len(v) > 200:
            raise HTTPException(422, f"answer '{f.id}' is too long (max 200)")
    body.answers = {k: v.strip() for k, v in body.answers.items() if v and v.strip()}


@router.post("/events/{slug}/participants", response_model=JoinOut, status_code=201,
             dependencies=[Depends(rate_limit("join", 300, 600))])
def join(slug: str, body: ParticipantCreate, db: Session = Depends(get_session)):
    e = _get_event(db, slug)
    cfg = event_config(e)
    # лимит участников на событие
    if db.scalar(select(func.count()).select_from(Participant).where(Participant.event_id == e.id)) >= cfg.max_participants:
        raise HTTPException(409, "event is full")
    _validate_answers(cfg, body)
    o, s, i = compute_vectors(body.offer, body.seek, body.interests, body.role)
    token = new_token()
    code = random_code()
    while db.scalar(select(Participant.id).where(Participant.card_code == code)):
        code = random_code()
    p = Participant(
        event_id=e.id, name=body.name.strip(), role=body.role.strip(), offer=body.offer.strip(),
        seek=body.seek.strip(), interests=body.interests, goal=body.goal,
        contacts={k: v for k, v in body.contacts.model_dump().items() if v},
        answers=body.answers, token_hash=hash_token(token), card_code=code,
        offer_vec=o, seek_vec=s, interest_vec=i,
    )
    db.add(p)
    db.commit()
    return JoinOut(participant=public(p), contacts=contacts_of(p), token=token, card_code=p.card_code)


MAX_MATERIALS = 50


@router.get("/events/{slug}/materials", response_model=list[MaterialOut])
def list_materials(e: Event = Depends(admin_event), db: Session = Depends(get_session)):
    return db.scalars(select(Material).where(Material.event_id == e.id)
                      .order_by(Material.created_at.desc(), Material.id)).all()


@router.post("/events/{slug}/materials", response_model=MaterialOut, status_code=201)
def add_material(body: MaterialIn, e: Event = Depends(admin_event), db: Session = Depends(get_session)):
    n = db.scalar(select(func.count()).select_from(Material).where(Material.event_id == e.id)) or 0
    if n >= MAX_MATERIALS:
        raise HTTPException(422, f"too many materials (max {MAX_MATERIALS})")
    m = Material(event_id=e.id, kind=body.kind, title=body.title, url=body.url)
    db.add(m)
    db.commit()
    return m


@router.delete("/events/{slug}/materials/{material_id}", status_code=204)
def delete_material(material_id: uuid.UUID, e: Event = Depends(admin_event), db: Session = Depends(get_session)):
    m = db.get(Material, material_id)
    if m is None or m.event_id != e.id:
        raise HTTPException(404, "material not found")
    db.delete(m)
    db.commit()


MAX_HUB_PARTICIPANTS = 200


@router.get("/events/{slug}/hub", response_model=HubOut, dependencies=[Depends(rate_limit("hub", 600, 60))])
def event_hub(slug: str, db: Session = Depends(get_session)):
    """Публичная страница события (NFC-карта события): инфо, программа, участники, материалы. Без контактов."""
    e = _get_event(db, slug)
    out = event_out(db, e)
    cfg = out.config
    people = None
    if cfg.modules.public_participants:
        rows = db.scalars(select(Participant).where(Participant.event_id == e.id)
                          .order_by(Participant.created_at.desc(), Participant.id).limit(MAX_HUB_PARTICIPANTS))
        people = [HubParticipant(name=p.name, role=p.role, interests=list(p.interests or [])[:5],
                                 card_code=p.card_code) for p in rows]
    mats = []
    if cfg.modules.materials:
        mats = list(db.scalars(select(Material).where(Material.event_id == e.id)
                               .order_by(Material.created_at.desc(), Material.id)))
    return HubOut(event=out, participants_count=out.participants_count, participants=people, materials=mats)


@router.get("/events/{slug}/cards", response_model=list[CardLink])
def list_cards(e: Event = Depends(admin_event), db: Session = Depends(get_session)):
    people = db.scalars(select(Participant).where(Participant.event_id == e.id)
                        .order_by(Participant.created_at, Participant.id))
    return [CardLink(participant_id=p.id, name=p.name, role=p.role, card_code=p.card_code) for p in people]


@router.get("/events/{slug}/admin", response_model=AdminOut)
def admin_view(e: Event = Depends(admin_event), db: Session = Depends(get_session)):
    people = list(db.scalars(select(Participant).where(Participant.event_id == e.id)
                             .order_by(Participant.created_at, Participant.id).limit(500)))
    n = db.scalar(select(func.count()).select_from(Participant).where(Participant.event_id == e.id)) or 0
    a, b = Like.__table__.alias("a"), Like.__table__.alias("b")
    pa = Participant.__table__.alias("pa")
    likes = db.scalar(select(func.count()).select_from(a).join(pa, pa.c.id == a.c.participant_id)
                      .where(pa.c.event_id == e.id, a.c.action == "like")) or 0
    pairs = db.scalar(
        select(func.count()).select_from(a)
        .join(b, (b.c.participant_id == a.c.target_id) & (b.c.target_id == a.c.participant_id))
        .join(pa, pa.c.id == a.c.participant_id)
        .where(pa.c.event_id == e.id, a.c.action == "like", b.c.action == "like", a.c.participant_id < b.c.participant_id)
    ) or 0
    return AdminOut(event=event_out(db, e), stats=AdminStats(participants=n, likes=likes, matches=pairs),
                    participants=[AdminParticipant(id=p.id, name=p.name, role=p.role) for p in people])


@router.put("/events/{slug}", response_model=EventOut)
def update_event(body: EventUpdate, e: Event = Depends(admin_event), db: Session = Depends(get_session)):
    e.config = normalize_config(body.config).model_dump()
    if body.name is not None:
        e.name = body.name.strip()
    db.commit()
    return event_out(db, e)


@router.post("/events/{slug}/preview", response_model=PreviewOut)
def preview(body: PreviewIn, e: Event = Depends(admin_event), db: Session = Depends(get_session)):
    people = list(db.scalars(select(Participant).where(Participant.event_id == e.id).order_by(Participant.created_at, Participant.id)))
    if body.participant_id is not None:
        me = next((i for i, p in enumerate(people) if p.id == body.participant_id), None)
        if me is None:
            raise HTTPException(404, "participant not found")
    else:
        me = 0 if people else None
    if me is None:
        return PreviewOut()
    if len(people) < 2:
        return PreviewOut(viewer=public(people[me]))
    cfg = normalize_config(body.config)
    recs = recommendations_for(people, me, set(), body.limit, cfg.weights.as_tuple(), cfg.scenario)
    return PreviewOut(viewer=public(people[me]), recommendations=recs)
