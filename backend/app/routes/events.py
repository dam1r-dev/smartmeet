import re
import secrets
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..db import get_session
from ..deps import admin_event, hash_token, new_token, platform_key
from ..ratelimit import rate_limit
from ..cardcode import random_code
from .. import images
from ..models import Checkin, Event, EventPhoto, Like, Material, Participant, ParticipantAvatar
from ..schemas import (AdminOut, AdminParticipant, AdminStats, CardLink, EventConfig, EventCreate, EventCreated,
                       EventOut, EventUpdate, HubOut, HubParticipant, JoinOut, TelegramLoginIn, TelegramLoginOut, MaterialIn, MaterialOut, ParticipantCreate, PhotoIn, PhotoOut,
                       PhotoPatch, PreviewIn, PreviewOut, normalize_config)
from ..service import (avatar_url, compute_vectors, contacts_of, event_config, event_out, profile_extras, public,
                       recommendations_for, select_fields_of)

router = APIRouter()
# чтения админки: лимит по IP, чтобы перебор admin-токена и опрос не были бесплатными
admin_get_limit = rate_limit("admin_get", 120, 60)
admin_write_limit = rate_limit("admin_write", 60, 60)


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
        if f.type == "select":
            if f.allow_other:
                if len(v) > 80:
                    raise HTTPException(422, f"answer '{f.id}' is too long (max 80)")
            elif v not in f.options:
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
    o, s, i = compute_vectors(body.offer, body.seek, body.interests, body.role, body.skills)
    token = new_token()
    code = random_code()
    while db.scalar(select(Participant.id).where(Participant.card_code == code)):
        code = random_code()
    p = Participant(
        event_id=e.id, name=body.name.strip(), role=body.role.strip(), offer=body.offer.strip(),
        seek=body.seek.strip(), interests=body.interests, goal=body.goal, goal_text=body.goal_text,
        contacts={k: v for k, v in body.contacts.model_dump().items() if v},
        answers=body.answers, token_hash=hash_token(token), card_code=code,
        offer_vec=o, seek_vec=s, interest_vec=i, **profile_extras(body),
    )
    db.add(p)
    db.commit()
    return JoinOut(participant=public(p), contacts=contacts_of(p), token=token, card_code=p.card_code)


@router.post("/events/{slug}/login/telegram", response_model=TelegramLoginOut,
             dependencies=[Depends(rate_limit("tg_login", 60, 600))])
def login_telegram(slug: str, body: TelegramLoginIn, db: Session = Depends(get_session)):
    """Обмен одноразового кода из бота на новый токен участника (старый токен перестаёт работать)."""
    e = _get_event(db, slug)
    p = db.scalar(select(Participant).where(
        Participant.event_id == e.id,
        Participant.login_code_hash == hash_token(body.code),
        Participant.login_code_expires > datetime.now(timezone.utc),
    ))
    if p is None:
        raise HTTPException(400, "Ссылка недействительна или устарела. Отправьте боту /login ещё раз.")
    token = new_token()
    p.token_hash = hash_token(token)
    p.login_code_hash = None
    p.login_code_expires = None
    p.tg_link_code = secrets.token_urlsafe(12)  # ссылка привязки, показанная на старом устройстве, больше не действует
    db.commit()
    return TelegramLoginOut(token=token, participant_id=p.id, slug=e.slug, name=p.name)


MAX_MATERIALS = 50


@router.get("/events/{slug}/materials", response_model=list[MaterialOut], dependencies=[Depends(admin_get_limit)])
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
        rows = db.scalars(select(Participant).where(Participant.event_id == e.id, Participant.map_visible.is_(True))
                          .order_by(Participant.created_at.desc(), Participant.id).limit(MAX_HUB_PARTICIPANTS))
        people = [HubParticipant(name=p.name, role=p.role, interests=list(p.interests or [])[:5],
                                 card_code=p.card_code, avatar_url=avatar_url(p), goal=p.goal,
                                 goal_text=p.goal_text if p.goal == "other" else None,
                                 level=getattr(p, "level", None)) for p in rows]
    mats = []
    if cfg.modules.materials:
        mats = list(db.scalars(select(Material).where(Material.event_id == e.id)
                               .order_by(Material.created_at.desc(), Material.id)))
    return HubOut(event=out, participants_count=out.participants_count, participants=people, materials=mats,
                  photos=_photos_out(db, e))


MAX_PHOTOS = 12
MAX_PHOTO_BYTES = 1_500_000


def _photo_rows(db: Session, e: Event) -> list[EventPhoto]:
    # data не грузим: только метаданные
    cols = (EventPhoto.id, EventPhoto.event_id, EventPhoto.content_type, EventPhoto.width, EventPhoto.height,
            EventPhoto.position, EventPhoto.caption, EventPhoto.created_at)
    return list(db.execute(select(*cols).where(EventPhoto.event_id == e.id)
                           .order_by(EventPhoto.position, EventPhoto.created_at, EventPhoto.id)))


def _photos_out(db: Session, e: Event) -> list[PhotoOut]:
    return [PhotoOut(id=r.id, url=f"/events/{e.slug}/photos/{r.id}", caption=r.caption, width=r.width, height=r.height)
            for r in _photo_rows(db, e)]


@router.get("/events/{slug}/photos", response_model=list[PhotoOut], dependencies=[Depends(rate_limit("photo_get", 1200, 60))])
def list_photos(slug: str, db: Session = Depends(get_session)):
    return _photos_out(db, _get_event(db, slug))


@router.post("/events/{slug}/photos", response_model=PhotoOut, status_code=201,
             dependencies=[Depends(rate_limit("photo_upload", 30, 60))])
def upload_photo(body: PhotoIn, e: Event = Depends(admin_event), db: Session = Depends(get_session)):
    """Загрузка фото в галерею: JSON {data_url: data:image/...;base64,..., caption}. jpeg/png/webp, до 1.5 МБ, до 12 шт."""
    try:
        declared, raw = images.decode_data_url(body.data_url)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    if declared not in images.ALLOWED:
        raise HTTPException(415, "only image/jpeg, image/png, image/webp are allowed")
    if len(raw) > MAX_PHOTO_BYTES:
        raise HTTPException(413, "photo is too large (max 1.5 MB)")
    ctype = images.sniff(raw)
    if ctype is None or ctype != declared:
        raise HTTPException(415, "file content does not match an allowed image type")
    n = db.scalar(select(func.count()).select_from(EventPhoto).where(EventPhoto.event_id == e.id)) or 0
    if n >= MAX_PHOTOS:
        raise HTTPException(409, f"too many photos (max {MAX_PHOTOS})")
    pos = db.scalar(select(func.max(EventPhoto.position)).where(EventPhoto.event_id == e.id))
    w, h = images.dimensions(raw, ctype)
    ph = EventPhoto(event_id=e.id, content_type=ctype, data=raw, width=w, height=h,
                    position=0 if pos is None else pos + 1, caption=body.caption)
    db.add(ph)
    db.commit()
    return PhotoOut(id=ph.id, url=f"/events/{e.slug}/photos/{ph.id}", caption=ph.caption, width=w, height=h)


def _get_photo(db: Session, e: Event, photo_id: uuid.UUID) -> EventPhoto:
    ph = db.get(EventPhoto, photo_id)
    if ph is None or ph.event_id != e.id:
        raise HTTPException(404, "photo not found")
    return ph


@router.get("/events/{slug}/photos/{photo_id}", dependencies=[Depends(rate_limit("photo_get", 1200, 60))])
def get_photo(slug: str, photo_id: uuid.UUID, db: Session = Depends(get_session)):
    ph = _get_photo(db, _get_event(db, slug), photo_id)
    return Response(content=ph.data, media_type=ph.content_type,
                    headers={"Cache-Control": "public, max-age=86400, immutable"})


@router.patch("/events/{slug}/photos/{photo_id}", response_model=PhotoOut)
def patch_photo(photo_id: uuid.UUID, body: PhotoPatch, e: Event = Depends(admin_event), db: Session = Depends(get_session)):
    """Подпись и/или порядок: position — новый индекс (0..n-1), остальные сдвигаются, позиции перенумеровываются."""
    ph = _get_photo(db, e, photo_id)
    if "caption" in body.model_fields_set:
        ph.caption = body.caption or None
    if body.position is not None:
        rows = list(db.scalars(select(EventPhoto).where(EventPhoto.event_id == e.id)
                               .order_by(EventPhoto.position, EventPhoto.created_at, EventPhoto.id)))
        rows = [r for r in rows if r.id != ph.id]
        rows.insert(min(body.position, len(rows)), ph)
        for i, r in enumerate(rows):
            r.position = i
    db.commit()
    return PhotoOut(id=ph.id, url=f"/events/{e.slug}/photos/{ph.id}", caption=ph.caption, width=ph.width, height=ph.height)


@router.delete("/events/{slug}/photos/{photo_id}", status_code=204)
def delete_photo(photo_id: uuid.UUID, e: Event = Depends(admin_event), db: Session = Depends(get_session)):
    db.delete(_get_photo(db, e, photo_id))
    db.commit()


@router.get("/events/{slug}/cards", response_model=list[CardLink], dependencies=[Depends(admin_get_limit)])
def list_cards(e: Event = Depends(admin_event), db: Session = Depends(get_session)):
    people = db.scalars(select(Participant).where(Participant.event_id == e.id)
                        .order_by(Participant.created_at, Participant.id))
    return [CardLink(participant_id=p.id, name=p.name, role=p.role, card_code=p.card_code) for p in people]


@router.get("/events/{slug}/admin", response_model=AdminOut, dependencies=[Depends(admin_get_limit)])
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


@router.delete("/events/{slug}/participants/{participant_id}", status_code=204, dependencies=[Depends(admin_write_limit)])
def delete_participant(participant_id: uuid.UUID, e: Event = Depends(admin_event), db: Session = Depends(get_session)):
    """Модерация: организатор удаляет анкету вместе с лайками, отметкой на карте и аватаркой."""
    p = db.get(Participant, participant_id)
    if p is None or p.event_id != e.id:
        raise HTTPException(404, "participant not found")
    db.execute(delete(Like).where(or_(Like.participant_id == p.id, Like.target_id == p.id)))
    db.execute(delete(Checkin).where(Checkin.participant_id == p.id))
    db.execute(delete(ParticipantAvatar).where(ParticipantAvatar.participant_id == p.id))
    db.delete(p)
    db.commit()
    return Response(status_code=204)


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
    recs = recommendations_for(people, me, set(), body.limit, cfg.weights.as_tuple(), cfg.scenario,
                              select_fields_of(cfg))
    return PreviewOut(viewer=public(people[me]), recommendations=recs)
