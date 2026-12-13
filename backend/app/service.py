"""Общая логика: сериализация профилей, эмбеддинги, мэтчи."""
from __future__ import annotations

import numpy as np
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import telegram as tg
from .config import settings
from .matching.embedder import get_embedder
from .matching.explain import get_explainer
from .matching.scoring import ProfileInfo, rank_candidates
from .models import Event, Like, Participant
from .schemas import Breakdown, Contacts, EventConfig, EventOut, Factor, PublicProfile, Recommendation, load_config


def avatar_url(p: Participant) -> str | None:
    """Относительный URL аватарки участника или None. Общая точка для профиля, ленты и карты события.
    Формат: /participants/{id}/avatar?v={версия}. Дёшево: версия хранится в participants.avatar_version."""
    v = getattr(p, "avatar_version", None)
    return f"/participants/{p.id}/avatar?v={v}" if v else None


def public(p: Participant) -> PublicProfile:
    return PublicProfile(id=p.id, name=p.name, role=p.role, offer=p.offer, seek=p.seek,
                         interests=list(p.interests or []), goal=p.goal,
                         goal_text=p.goal_text if p.goal == "other" else None,
                         answers=dict(p.answers or {}),
                         level=p.level, skills=list(p.skills or []), languages=list(p.languages or []),
                         work_format=p.work_format, bio=p.bio, avatar_url=avatar_url(p))


def profile_extras(body) -> dict:
    """Необязательные поля анкеты из ParticipantCreate -> kwargs/атрибуты Participant."""
    return {"level": body.level, "skills": list(body.skills), "languages": list(body.languages),
            "work_format": body.work_format, "bio": body.bio}


def contacts_of(p: Participant) -> Contacts:
    # из БД читаем без валидации: старые анкеты не должны ломать выдачу из-за новых правил формата
    known = {k: v for k, v in (p.contacts or {}).items() if k in Contacts.model_fields}
    return Contacts.model_construct(**known)


def event_out(db: Session, e: Event) -> EventOut:
    n = db.scalar(select(func.count()).select_from(Participant).where(Participant.event_id == e.id)) or 0
    return EventOut(id=e.id, slug=e.slug, name=e.name, participants_count=n, config=event_config(e),
                    telegram_bot=settings.telegram_bot_username if tg.login_link(e.slug) else None)


def event_config(e: Event) -> EventConfig:
    return load_config(e.config)


def _dump(p: Participant) -> dict:
    return {"name": p.name, "role": p.role, "offer": p.offer, "seek": p.seek,
            "interests": list(p.interests or []), "goal": p.goal,
            "goal_text": p.goal_text if p.goal == "other" else None,
            "skills": list(p.skills or []), "level": p.level, "languages": list(p.languages or []),
            "work_format": p.work_format}


def _info(p: Participant) -> ProfileInfo:
    return ProfileInfo(goal=p.goal, interests=list(p.interests or []), skills=list(p.skills or []), level=p.level,
                       languages=list(p.languages or []), work_format=p.work_format,
                       answers=dict(p.answers or {}), seek=p.seek or "", role=p.role or "")


def recommendations_for(people: list[Participant], me: int, exclude: set[int], limit: int,
                        weights: tuple[float, float, float], scenario: str | None = None,
                        select_fields: dict[str, str] | None = None) -> list[Recommendation]:
    """Рекомендации для people[me] с заданными весами и сценарием (общий код /recommendations и preview).
    select_fields: {id: label} select-полей анкеты события (для фактора «Ответы организатора»)."""
    off, sk, it = vec_arrays(people)
    picks = rank_candidates(me, off, sk, it, [_info(x) for x in people], exclude, limit, weights, scenario, select_fields)
    ex = get_explainer()
    out = []
    for c in picks:
        other = people[c.index]
        m, i, g = c.breakdown
        reason, ice = ex.explain(_dump(people[me]), _dump(other), c.factors)
        out.append(Recommendation(
            participant=public(other), score=round(c.score, 4), percent=round(100 * c.score),
            factors=[Factor(**f) for f in c.factors],
            breakdown=Breakdown(mutual=round(m, 4), interest=round(i, 4), goal=round(g, 4)),
            reason=reason, icebreaker=ice))
    return out


def select_fields_of(cfg: EventConfig) -> dict[str, str]:
    return {f.id: f.label for f in cfg.fields if f.type == "select"}


def compute_vectors(offer: str, seek: str, interests: list[str], role: str, skills: list[str] | None = None):
    emb = get_embedder()
    if skills:  # навыки усиливают «что предлагаю» (без них векторы прежние)
        offer = f"{offer}. Навыки: {', '.join(skills)}"
    interest_text = ", ".join(interests) if interests else (role or offer)
    o = emb.embed([offer], "passage")[0]
    s = emb.embed([seek], "query")[0]
    i = emb.embed([interest_text], "passage")[0]
    return o, s, i


def mutual_matches(db: Session, me: Participant) -> list[tuple[Participant, object]]:
    """[(other, time_of_match)] — новые сверху. Время = позднее из двух лайков."""
    mine = Like.__table__.alias("m")
    theirs = Like.__table__.alias("t")
    rows = db.execute(
        select(Participant, func.greatest(mine.c.created_at, theirs.c.created_at).label("at"))
        .select_from(mine)
        .join(theirs, (theirs.c.participant_id == mine.c.target_id) & (theirs.c.target_id == mine.c.participant_id))
        .join(Participant, Participant.id == mine.c.target_id)
        .where(mine.c.participant_id == me.id, mine.c.action == "like", theirs.c.action == "like")
        .order_by(func.greatest(mine.c.created_at, theirs.c.created_at).desc())
    ).all()
    return [(r[0], r[1]) for r in rows]


def vec_arrays(people: list[Participant]):
    off = np.stack([np.asarray(p.offer_vec, dtype=np.float64) for p in people])
    sk = np.stack([np.asarray(p.seek_vec, dtype=np.float64) for p in people])
    it = np.stack([np.asarray(p.interest_vec, dtype=np.float64) for p in people])
    return off, sk, it
