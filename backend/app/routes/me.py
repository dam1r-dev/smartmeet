import secrets

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import telegram as tg
from ..db import get_session
from ..deps import current_participant
from ..ratelimit import rate_limit
from ..models import Event, Like, Participant
from ..schemas import LikeIn, LikeOut, MatchOut, MeOut, ParticipantCreate, Recommendation
from ..service import (compute_vectors, contacts_of, event_config, event_out, mutual_matches, profile_extras, public,
                       recommendations_for, select_fields_of)
from .events import _validate_answers

router = APIRouter()


@router.get("/me", response_model=MeOut, dependencies=[Depends(rate_limit("me_get", 120, 60, by="token"))])
def me(p: Participant = Depends(current_participant), db: Session = Depends(get_session)):
    ev = db.get(Event, p.event_id)
    return MeOut(participant=public(p), contacts=contacts_of(p), event=event_out(db, ev), card_code=p.card_code,
                 telegram_link=tg.deep_link(p), telegram_connected=p.tg_chat_id is not None,
                 telegram_login_link=tg.login_link(ev.slug))


@router.put("/me", response_model=MeOut, dependencies=[Depends(rate_limit("profile", 30, 60, by="token"))])
def update_me(body: ParticipantCreate, p: Participant = Depends(current_participant), db: Session = Depends(get_session)):
    """Участник правит свою анкету; лайки и мэтчи сохраняются, векторы пересчитываются."""
    ev = db.get(Event, p.event_id)
    _validate_answers(event_config(ev), body)
    p.offer_vec, p.seek_vec, p.interest_vec = compute_vectors(body.offer, body.seek, body.interests, body.role, body.skills)
    p.name, p.role = body.name.strip(), body.role.strip()
    p.offer, p.seek = body.offer.strip(), body.seek.strip()
    p.interests, p.goal, p.goal_text = body.interests, body.goal, body.goal_text
    p.contacts = {k: v for k, v in body.contacts.model_dump().items() if v}
    p.answers = body.answers
    for k, v in profile_extras(body).items():
        setattr(p, k, v)
    db.commit()
    return MeOut(participant=public(p), contacts=contacts_of(p), event=event_out(db, ev), card_code=p.card_code,
                 telegram_link=tg.deep_link(p), telegram_connected=p.tg_chat_id is not None,
                 telegram_login_link=tg.login_link(ev.slug))


@router.get("/recommendations", response_model=list[Recommendation],
            dependencies=[Depends(rate_limit("recs", 60, 60, by="token"))])
def recommendations(
    limit: int = Query(5, ge=1, le=20),
    p: Participant = Depends(current_participant),
    db: Session = Depends(get_session),
):
    people = list(db.scalars(select(Participant).where(Participant.event_id == p.event_id).order_by(Participant.created_at, Participant.id)))
    idx = {x.id: i for i, x in enumerate(people)}
    seen = set(db.scalars(select(Like.target_id).where(Like.participant_id == p.id)))
    matched = {o.id for o, _ in mutual_matches(db, p)}
    exclude = {idx[t] for t in (seen | matched) if t in idx}
    cfg = event_config(db.get(Event, p.event_id))
    return recommendations_for(people, idx[p.id], exclude, limit, cfg.weights.as_tuple(), cfg.scenario,
                               select_fields_of(cfg))


@router.post("/likes", response_model=LikeOut, response_model_exclude_none=True,
             dependencies=[Depends(rate_limit("likes", 120, 60, by="token"))])
def like(body: LikeIn, bg: BackgroundTasks, p: Participant = Depends(current_participant), db: Session = Depends(get_session)):
    target = db.get(Participant, body.target_id)
    if target is None:
        raise HTTPException(404, "target not found")
    if target.id == p.id:
        raise HTTPException(400, "cannot like yourself")
    if target.event_id != p.event_id:
        raise HTTPException(400, "target is in another event")
    existing = db.scalar(select(Like).where(Like.participant_id == p.id, Like.target_id == target.id))
    # уведомление в Telegram — только для нового лайка или перехода skip -> like, не на повторный лайк
    fresh_like = existing is None or existing.action != "like"
    if existing:
        existing.action = body.action
        from ..models import now
        existing.created_at = now()
    else:
        db.add(Like(participant_id=p.id, target_id=target.id, action=body.action))
    db.commit()
    if body.action == "like":
        if target.is_bot and not db.scalar(select(Like.id).where(Like.participant_id == target.id, Like.target_id == p.id)):
            # демо-бот отвечает взаимностью, чтобы можно было показать момент обмена контактами
            db.add(Like(participant_id=target.id, target_id=p.id, action="like"))
            db.commit()
        back = db.scalar(select(Like).where(Like.participant_id == target.id, Like.target_id == p.id, Like.action == "like"))
        if back:
            if fresh_like and target.tg_chat_id and not target.is_bot:
                # цель получает контакты инициатора; инициатор видит мэтч на экране
                ev = db.get(Event, p.event_id)
                bg.add_task(tg.notify_match, target.tg_chat_id, ev.name, ev.slug, p.name, p.role, contacts_of(p).model_dump())
            return LikeOut(matched=True, match=MatchOut(participant=public(target), contacts=contacts_of(target)))
    return LikeOut(matched=False)


@router.get("/matches", response_model=list[MatchOut], dependencies=[Depends(rate_limit("matches_get", 120, 60, by="token"))])
def matches(p: Participant = Depends(current_participant), db: Session = Depends(get_session)):
    return [MatchOut(participant=public(o), contacts=contacts_of(o)) for o, _ in mutual_matches(db, p)]


@router.post("/me/telegram/disconnect", status_code=204, dependencies=[Depends(rate_limit("tg_disconnect", 10, 60, by="token"))])
def telegram_disconnect(p: Participant = Depends(current_participant), db: Session = Depends(get_session)):
    """Отвязать Telegram: chat_id очищается, старая ссылка привязки перестаёт работать."""
    p.tg_chat_id = None
    p.tg_link_code = secrets.token_urlsafe(12)
    p.login_code_hash = None  # ссылки входа, выданные до отключения, тоже перестают работать
    p.login_code_expires = None
    db.commit()
    return Response(status_code=204)
