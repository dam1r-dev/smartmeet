from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_session
from ..deps import current_participant
from ..matching.explain import get_explainer
from ..matching.scoring import recommend
from ..models import Event, Like, Participant
from ..schemas import LikeIn, LikeOut, MatchOut, MeOut, Recommendation
from ..service import contacts_of, event_out, mutual_matches, public, vec_arrays

router = APIRouter()


def _dump(p: Participant) -> dict:
    return {"name": p.name, "role": p.role, "offer": p.offer, "seek": p.seek,
            "interests": list(p.interests or []), "goal": p.goal}


@router.get("/me", response_model=MeOut)
def me(p: Participant = Depends(current_participant), db: Session = Depends(get_session)):
    ev = db.get(Event, p.event_id)
    return MeOut(participant=public(p), contacts=contacts_of(p), event=event_out(db, ev))


@router.get("/recommendations", response_model=list[Recommendation])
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
    off, sk, it = vec_arrays(people)
    picks = recommend(idx[p.id], off, sk, it, [x.goal for x in people], exclude, limit)
    ex = get_explainer()
    out = []
    for j, score in picks:
        other = people[j]
        reason, ice = ex.explain(_dump(p), _dump(other))
        out.append(Recommendation(participant=public(other), score=round(max(0.0, min(1.0, score)), 4), reason=reason, icebreaker=ice))
    return out


@router.post("/likes", response_model=LikeOut, response_model_exclude_none=True)
def like(body: LikeIn, p: Participant = Depends(current_participant), db: Session = Depends(get_session)):
    target = db.get(Participant, body.target_id)
    if target is None:
        raise HTTPException(404, "target not found")
    if target.id == p.id:
        raise HTTPException(400, "cannot like yourself")
    if target.event_id != p.event_id:
        raise HTTPException(400, "target is in another event")
    existing = db.scalar(select(Like).where(Like.participant_id == p.id, Like.target_id == target.id))
    if existing:
        existing.action = body.action
        from ..models import now
        existing.created_at = now()
    else:
        db.add(Like(participant_id=p.id, target_id=target.id, action=body.action))
    db.commit()
    if body.action == "like":
        back = db.scalar(select(Like).where(Like.participant_id == target.id, Like.target_id == p.id, Like.action == "like"))
        if back:
            return LikeOut(matched=True, match=MatchOut(participant=public(target), contacts=contacts_of(target)))
    return LikeOut(matched=False)


@router.get("/matches", response_model=list[MatchOut])
def matches(p: Participant = Depends(current_participant), db: Session = Depends(get_session)):
    return [MatchOut(participant=public(o), contacts=contacts_of(o)) for o, _ in mutual_matches(db, p)]
