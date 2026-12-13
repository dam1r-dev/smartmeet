"""Карта мероприятия: зоны на плане, отметки «Я здесь», живые узлы и мэтчи; активность участников.

Публичные данные не содержат контактов и токенов. Админ-ручки — по X-Admin-Token (deps.admin_event),
участник — по X-Participant-Token (deps.current_participant).
"""
from __future__ import annotations

import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import images, service
from ..db import get_session
from ..deps import admin_event, current_participant
from ..models import Checkin, Event, EventMap, EventMapPlan, Like, Participant, now
from ..ratelimit import rate_limit

router = APIRouter()

MAX_ZONES = 20
MAX_NODES = 300
MAX_PLAN_BYTES = 2_000_000
CHECKIN_TTL = timedelta(hours=3)
_ZONE_ID = re.compile(r"^[a-z0-9_-]{1,24}$")
_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")


# ---------- схемы ----------
class Zone(BaseModel):
    id: str
    name: str = Field(min_length=1, max_length=40)
    emoji: Optional[str] = Field(default=None, max_length=4)
    x: float = Field(ge=0, le=100)
    y: float = Field(ge=0, le=100)
    color: Optional[str] = None

    @field_validator("id")
    @classmethod
    def _id(cls, v):
        v = v.strip().lower()
        if not _ZONE_ID.match(v):
            raise ValueError("zone id must match ^[a-z0-9_-]{1,24}$")
        return v

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, v):
        return v.strip() if isinstance(v, str) else v

    @field_validator("emoji", "color", mode="before")
    @classmethod
    def _blank(cls, v):
        if isinstance(v, str):
            v = v.strip()
            return v or None
        return v

    @field_validator("color")
    @classmethod
    def _color(cls, v):
        if v is not None and not _COLOR.match(v):
            raise ValueError("color must be #rrggbb")
        return v.lower() if v else v


class MapUpdate(BaseModel):
    zones: Optional[list[Zone]] = Field(default=None, max_length=MAX_ZONES)
    show_matches: Optional[bool] = None
    enabled: Optional[bool] = None
    watermark: Optional[str] = Field(default=None, max_length=60)  # "" — убрать надпись

    @field_validator("zones")
    @classmethod
    def _uniq(cls, v):
        if v is not None and len({z.id for z in v}) != len(v):
            raise ValueError("duplicate zone ids")
        return v


class PlanIn(BaseModel):
    data_url: str = Field(max_length=4_000_000)


class CheckinIn(BaseModel):
    zone_id: Optional[str] = Field(default=None, max_length=24)


class VisibilityIn(BaseModel):
    visible: bool


class MapNode(BaseModel):
    id: uuid.UUID
    name: str
    role: str
    avatar_url: Optional[str] = None
    zone_id: Optional[str] = None
    card_code: str


class MapEdge(BaseModel):
    a: uuid.UUID
    b: uuid.UUID


class MapOut(BaseModel):
    enabled: bool
    plan_url: Optional[str] = None
    zones: list[Zone]
    show_matches: bool
    watermark: Optional[str] = None
    nodes: list[MapNode]
    edges: list[MapEdge]
    counts: dict[str, int]
    total: int
    updated_at: datetime


class MapState(BaseModel):
    zone_id: Optional[str] = None
    visible: bool = True


class ActivityRow(BaseModel):
    label: str
    value: str
    points: int
    max_points: int


class ActivityOut(BaseModel):
    score: int
    rank: int
    total: int
    breakdown: list[ActivityRow]


class TopRow(BaseModel):
    name: str
    score: int


# ---------- помощники ----------
def _event(db: Session, slug: str) -> Event:
    e = db.scalar(select(Event).where(Event.slug == slug.lower()))
    if e is None:
        raise HTTPException(404, "event not found")
    return e


def _map_row(db: Session, e: Event) -> EventMap | None:
    return db.get(EventMap, e.id)


def _zones_of(row: EventMap | None) -> list[Zone]:
    out = []
    for z in (row.zones if row else None) or []:
        try:
            out.append(Zone.model_validate(z))
        except Exception:
            continue
    return out


def _plan_url(db: Session, e: Event) -> str | None:
    ts = db.scalar(select(EventMapPlan.updated_at).where(EventMapPlan.event_id == e.id))
    return None if ts is None else f"/events/{e.slug}/map/plan?v={int(ts.timestamp())}"


def _fresh_cutoff() -> datetime:
    return datetime.now(timezone.utc) - CHECKIN_TTL


def build_map(db: Session, e: Event, admin: bool = False) -> MapOut:
    """Публичная карта. admin=True (ответ организатору на его правки) показывает узлы всегда."""
    row = _map_row(db, e)
    zones = _zones_of(row)
    zone_ids = {z.id for z in zones}
    show_matches = True if row is None else row.show_matches
    enabled = True if row is None else row.enabled
    # публично узлы и рёбра отдаём, только если карта включена и список участников события не скрыт организатором
    expose = admin or (enabled and service.event_config(e).modules.public_participants)
    people = list(db.scalars(
        select(Participant).where(Participant.event_id == e.id, Participant.map_visible.is_(True))
        .order_by(Participant.created_at, Participant.id).limit(MAX_NODES))) if expose else []
    ids = {p.id for p in people}
    where: dict[uuid.UUID, str] = {}
    for c in db.scalars(select(Checkin).where(Checkin.event_id == e.id, Checkin.updated_at >= _fresh_cutoff())):
        if c.zone_id in zone_ids:
            where[c.participant_id] = c.zone_id
    counts = {z.id: 0 for z in zones}
    nodes = []
    for p in people:
        zid = where.get(p.id)
        if zid:
            counts[zid] += 1
        nodes.append(MapNode(id=p.id, name=p.name, role=p.role, avatar_url=service.avatar_url(p), zone_id=zid,
                             card_code=p.card_code))
    edges: list[MapEdge] = []
    if show_matches and len(ids) > 1:
        a, b = Like.__table__.alias("a"), Like.__table__.alias("b")
        rows = db.execute(
            select(a.c.participant_id, a.c.target_id).select_from(a)
            .join(b, (b.c.participant_id == a.c.target_id) & (b.c.target_id == a.c.participant_id))
            .where(a.c.action == "like", b.c.action == "like", a.c.participant_id < b.c.participant_id,
                   a.c.participant_id.in_(ids), a.c.target_id.in_(ids))
        ).all()
        edges = [MapEdge(a=r[0], b=r[1]) for r in rows]
    total = db.scalar(select(func.count()).select_from(Participant).where(Participant.event_id == e.id)) or 0
    return MapOut(enabled=enabled, plan_url=_plan_url(db, e), zones=zones, watermark=row.watermark if row else None,
                  show_matches=show_matches, nodes=nodes, edges=edges, counts=counts, total=total, updated_at=now())


# ---------- публичная карта ----------
@router.get("/events/{slug}/map", response_model=MapOut, dependencies=[Depends(rate_limit("map_get", 1200, 60))])
def get_map(slug: str, db: Session = Depends(get_session)):
    return build_map(db, _event(db, slug))


@router.get("/events/{slug}/map/plan", dependencies=[Depends(rate_limit("map_plan", 600, 60))])
def get_plan(slug: str, db: Session = Depends(get_session)):
    e = _event(db, slug)
    pl = db.get(EventMapPlan, e.id)
    if pl is None:
        raise HTTPException(404, "plan not found")
    # URL содержит ?v=<метка времени>, поэтому кэшировать можно надолго
    return Response(content=pl.data, media_type=pl.content_type,
                    headers={"Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff"})


# ---------- организатор ----------
@router.put("/events/{slug}/map", response_model=MapOut, dependencies=[Depends(rate_limit("map_admin", 60, 60))])
def put_map(body: MapUpdate, e: Event = Depends(admin_event), db: Session = Depends(get_session)):
    row = _map_row(db, e)
    if row is None:
        row = EventMap(event_id=e.id, zones=[], show_matches=True, enabled=True)
        db.add(row)
    if body.zones is not None:
        row.zones = [z.model_dump() for z in body.zones]
        keep = [z.id for z in body.zones]
        # отметки в удалённых зонах снимаем
        q = Checkin.__table__.delete().where(Checkin.event_id == e.id)
        if keep:
            q = q.where(Checkin.zone_id.notin_(keep))
        db.execute(q)
    if body.show_matches is not None:
        row.show_matches = body.show_matches
    if body.enabled is not None:
        row.enabled = body.enabled
    if body.watermark is not None:
        row.watermark = " ".join(body.watermark.split()) or None
    row.updated_at = now()
    db.commit()
    return build_map(db, e, admin=True)


@router.put("/events/{slug}/map/plan", response_model=MapOut, dependencies=[Depends(rate_limit("map_plan_up", 20, 60))])
def put_plan(body: PlanIn, e: Event = Depends(admin_event), db: Session = Depends(get_session)):
    """План зала: JSON {data_url}. jpeg/png/webp, до 2 МБ после декодирования; тип проверяется по сигнатуре."""
    try:
        declared, raw = images.decode_data_url(body.data_url)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    if declared not in images.ALLOWED:
        raise HTTPException(415, "only image/jpeg, image/png, image/webp are allowed")
    if len(raw) > MAX_PLAN_BYTES:
        raise HTTPException(413, "plan is too large (max 2 MB)")
    ctype = images.sniff(raw)
    if ctype is None or ctype != declared:
        raise HTTPException(415, "file content does not match an allowed image type")
    w, h = images.dimensions(raw, ctype)
    pl = db.get(EventMapPlan, e.id)
    if pl is None:
        db.add(EventMapPlan(event_id=e.id, content_type=ctype, data=raw, width=w, height=h, updated_at=now()))
    else:
        pl.content_type, pl.data, pl.width, pl.height, pl.updated_at = ctype, raw, w, h, now()
    db.commit()
    return build_map(db, e, admin=True)


@router.delete("/events/{slug}/map/plan", status_code=204)
def delete_plan(e: Event = Depends(admin_event), db: Session = Depends(get_session)):
    pl = db.get(EventMapPlan, e.id)
    if pl is not None:
        db.delete(pl)
        db.commit()
    return Response(status_code=204)


# ---------- участник ----------
def _require_map(db: Session, p: Participant) -> tuple[Event, list[Zone]]:
    e = db.get(Event, p.event_id)
    row = _map_row(db, e)
    if row is not None and not row.enabled:
        raise HTTPException(409, "map is disabled")
    return e, _zones_of(row)


@router.post("/me/checkin", response_model=MapState, dependencies=[Depends(rate_limit("checkin", 30, 60, by="token"))])
def checkin(body: CheckinIn, p: Participant = Depends(current_participant), db: Session = Depends(get_session)):
    e, zones = _require_map(db, p)
    cur = db.get(Checkin, p.id)
    if body.zone_id is None:
        if cur is not None:
            db.delete(cur)
            db.commit()
        return MapState(zone_id=None, visible=p.map_visible)
    if body.zone_id not in {z.id for z in zones}:
        raise HTTPException(422, "unknown zone")
    stale = cur is None or cur.zone_id != body.zone_id or cur.updated_at < _fresh_cutoff()
    if cur is None:
        db.add(Checkin(participant_id=p.id, event_id=p.event_id, zone_id=body.zone_id, updated_at=now()))
    else:
        cur.zone_id, cur.updated_at = body.zone_id, now()
    if stale:
        p.checkins_count = (p.checkins_count or 0) + 1
    db.commit()
    return MapState(zone_id=body.zone_id, visible=p.map_visible)


@router.get("/me/map-state", response_model=MapState, dependencies=[Depends(rate_limit("map_state", 240, 60, by="token"))])
def map_state(p: Participant = Depends(current_participant), db: Session = Depends(get_session)):
    row = _map_row(db, db.get(Event, p.event_id))
    zone_ids = {z.id for z in _zones_of(row)}
    c = db.get(Checkin, p.id)
    zid = c.zone_id if c and c.zone_id in zone_ids and c.updated_at >= _fresh_cutoff() else None
    return MapState(zone_id=zid, visible=p.map_visible)


@router.post("/me/map-visibility", response_model=MapState, dependencies=[Depends(rate_limit("map_vis", 30, 60, by="token"))])
def map_visibility(body: VisibilityIn, p: Participant = Depends(current_participant), db: Session = Depends(get_session)):
    p.map_visible = body.visible
    db.commit()
    return map_state(p, db)


# ---------- активность ----------
# профиль: до 30 очков за заполненность необязательных полей; остальное — действия на событии
P_PROFILE, P_LIKES, P_MATCH, P_CHECKIN, P_TG = 30, 20, 25, 15, 10
# поля анкеты, которые участник может заполнить сверх обязательных (goal_text не считаем: он нужен только при goal=other)
_OPTIONAL_FIELDS = ("role", "interests", "answers", "bio", "skills", "level", "languages", "work_format")


def _filled(v) -> bool:
    if v is None:
        return False
    if isinstance(v, str):
        return bool(v.strip())
    if isinstance(v, (list, dict, tuple, set)):
        return len(v) > 0
    return bool(v)


def profile_completeness(p: Participant) -> tuple[int, int]:
    """(заполнено, всего) по необязательным полям; новые колонки читаются через getattr, отсутствующие не учитываются."""
    present = [f for f in _OPTIONAL_FIELDS if hasattr(p, f)]
    filled = sum(1 for f in present if _filled(getattr(p, f, None)))
    total = len(present)
    # контакты (кроме telegram, он считается отдельно) и аватар
    total += 2
    contacts = dict(p.contacts or {})
    filled += 1 if any(v for k, v in contacts.items() if k != "telegram") else 0
    filled += 1 if service.avatar_url(p) else 0
    return filled, total


def _pts(value: int, per: int, cap: int) -> int:
    return min(cap, value * per)


def activity_rows(db: Session, event_id: uuid.UUID) -> list[tuple[Participant, int, list[ActivityRow]]]:
    people = list(db.scalars(select(Participant).where(Participant.event_id == event_id)))
    if not people:
        return []
    likes_by = dict(db.execute(
        select(Like.participant_id, func.count()).join(Participant, Participant.id == Like.participant_id)
        .where(Participant.event_id == event_id, Like.action == "like").group_by(Like.participant_id)).all())
    a, b = Like.__table__.alias("a"), Like.__table__.alias("b")
    pa = Participant.__table__.alias("pa")
    matches_by = dict(db.execute(
        select(a.c.participant_id, func.count()).select_from(a)
        .join(b, (b.c.participant_id == a.c.target_id) & (b.c.target_id == a.c.participant_id))
        .join(pa, pa.c.id == a.c.participant_id)
        .where(pa.c.event_id == event_id, a.c.action == "like", b.c.action == "like")
        .group_by(a.c.participant_id)).all())
    out = []
    for p in people:
        f, t = profile_completeness(p)
        prof = round(P_PROFILE * f / t) if t else 0
        likes = int(likes_by.get(p.id, 0))
        mt = int(matches_by.get(p.id, 0))
        ck = int(getattr(p, "checkins_count", 0) or 0)
        tg = p.tg_chat_id is not None
        rows = [
            ActivityRow(label="Заполненность анкеты", value=f"{f} из {t}", points=prof, max_points=P_PROFILE),
            ActivityRow(label="Лайки", value=str(likes), points=_pts(likes, 2, P_LIKES), max_points=P_LIKES),
            ActivityRow(label="Взаимные мэтчи", value=str(mt), points=_pts(mt, 8, P_MATCH), max_points=P_MATCH),
            ActivityRow(label="Отметки «Я здесь»", value=str(ck), points=_pts(ck, 5, P_CHECKIN), max_points=P_CHECKIN),
            ActivityRow(label="Telegram подключён", value="да" if tg else "нет", points=P_TG if tg else 0, max_points=P_TG),
        ]
        out.append((p, min(100, sum(r.points for r in rows)), rows))
    return out


def _ranked(rows):
    # боты — демо-участники: в рейтинге наград не участвуют
    real = [r for r in rows if not r[0].is_bot]
    real.sort(key=lambda r: (-r[1], r[0].created_at, str(r[0].id)))
    return real


@router.get("/me/activity", response_model=ActivityOut, dependencies=[Depends(rate_limit("activity", 120, 60, by="token"))])
def my_activity(p: Participant = Depends(current_participant), db: Session = Depends(get_session)):
    rows = activity_rows(db, p.event_id)
    mine = next(r for r in rows if r[0].id == p.id)
    ranked = _ranked(rows)
    pos = next((i for i, r in enumerate(ranked) if r[0].id == p.id), None)
    rank = pos + 1 if pos is not None else 1 + sum(1 for r in ranked if r[1] > mine[1])
    return ActivityOut(score=mine[1], rank=rank, total=len(ranked) if not p.is_bot else len(ranked) + 1, breakdown=mine[2])


@router.get("/events/{slug}/activity/top", response_model=list[TopRow], dependencies=[Depends(rate_limit("admin_get", 120, 60))])
def activity_top(e: Event = Depends(admin_event), db: Session = Depends(get_session)):
    return [TopRow(name=r[0].name, score=r[1]) for r in _ranked(activity_rows(db, e.id))[:10]]
