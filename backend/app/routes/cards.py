from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_session
from ..deps import hash_token
from ..ratelimit import rate_limit
from ..models import Event, Like, Material, Participant
from ..schemas import CardOut, MatchOut
from ..service import contacts_of, event_config, event_out, mutual_matches, public

router = APIRouter()


def optional_participant(
    x_participant_token: str | None = Header(default=None),
    db: Session = Depends(get_session),
) -> Participant | None:
    """Участник по токену или None (страница карты публична, невалидный токен не ошибка)."""
    if not x_participant_token:
        return None
    return db.scalar(select(Participant).where(Participant.token_hash == hash_token(x_participant_token)))


@router.get("/cards/{code}", response_model=CardOut, dependencies=[Depends(rate_limit("card", 600, 60))])
def get_card(code: str, viewer: Participant | None = Depends(optional_participant),
             db: Session = Depends(get_session)):
    owner = db.scalar(select(Participant).where(Participant.card_code == code.strip().upper()))
    if owner is None:
        raise HTTPException(404, "card not found")
    event = db.get(Event, owner.event_id)
    cfg = event_config(event)

    relation = "anonymous"
    matches: list[MatchOut] = []
    if viewer is not None and viewer.event_id == owner.event_id:
        if viewer.id == owner.id:
            relation = "self"
            matches = [MatchOut(participant=public(o), contacts=contacts_of(o)) for o, _ in mutual_matches(db, viewer)]
        else:
            mine = db.scalar(select(Like.id).where(Like.participant_id == viewer.id, Like.target_id == owner.id,
                                                   Like.action == "like"))
            back = db.scalar(select(Like.id).where(Like.participant_id == owner.id, Like.target_id == viewer.id,
                                                   Like.action == "like"))
            relation = "matched" if mine and back else "liked" if mine else "none"

    materials = []
    if cfg.phase == "finished":
        materials = list(db.scalars(select(Material).where(Material.event_id == owner.event_id)
                                    .order_by(Material.created_at.desc(), Material.id)))
    return CardOut(
        code=owner.card_code, participant=public(owner), event=event_out(db, event), relation=relation,
        contacts=contacts_of(owner) if relation in ("self", "matched") else None,
        materials=materials, matches=matches,
    )
