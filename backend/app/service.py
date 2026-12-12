"""Общая логика: сериализация профилей, эмбеддинги, мэтчи."""
from __future__ import annotations

import numpy as np
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .matching.embedder import get_embedder
from .matching.explain import get_explainer
from .matching.scoring import recommend_detailed
from .models import Event, Like, Participant
from .schemas import Breakdown, Contacts, EventConfig, EventOut, PublicProfile, Recommendation, load_config


def public(p: Participant) -> PublicProfile:
    return PublicProfile(id=p.id, name=p.name, role=p.role, offer=p.offer, seek=p.seek,
                         interests=list(p.interests or []), goal=p.goal,
                         goal_text=p.goal_text if p.goal == "other" else None,
                         answers=dict(p.answers or {}))


def contacts_of(p: Participant) -> Contacts:
    return Contacts(**(p.contacts or {}))


def event_out(db: Session, e: Event) -> EventOut:
    n = db.scalar(select(func.count()).select_from(Participant).where(Participant.event_id == e.id)) or 0
    return EventOut(id=e.id, slug=e.slug, name=e.name, participants_count=n, config=event_config(e))


def event_config(e: Event) -> EventConfig:
    return load_config(e.config)


def _dump(p: Participant) -> dict:
    return {"name": p.name, "role": p.role, "offer": p.offer, "seek": p.seek,
            "interests": list(p.interests or []), "goal": p.goal,
            "goal_text": p.goal_text if p.goal == "other" else None}


def recommendations_for(people: list[Participant], me: int, exclude: set[int], limit: int,
                        weights: tuple[float, float, float], scenario: str | None = None) -> list[Recommendation]:
    """Рекомендации для people[me] с заданными весами и сценарием (общий код /recommendations и preview)."""
    off, sk, it = vec_arrays(people)
    picks = recommend_detailed(me, off, sk, it, [x.goal for x in people], exclude, limit, weights, scenario)
    ex = get_explainer()
    out = []
    for j, score, (m, i, g) in picks:
        other = people[j]
        reason, ice = ex.explain(_dump(people[me]), _dump(other))
        out.append(Recommendation(
            participant=public(other), score=round(max(0.0, min(1.0, score)), 4),
            breakdown=Breakdown(mutual=round(m, 4), interest=round(i, 4), goal=round(g, 4)),
            reason=reason, icebreaker=ice))
    return out


def compute_vectors(offer: str, seek: str, interests: list[str], role: str):
    emb = get_embedder()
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
