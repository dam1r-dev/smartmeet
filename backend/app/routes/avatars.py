"""Аватарки участников: PUT/DELETE /me/avatar и публичная отдача GET /participants/{id}/avatar."""
import uuid

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from .. import images
from ..db import get_session
from ..deps import current_participant
from ..models import Participant, ParticipantAvatar
from ..ratelimit import rate_limit
from ..schemas import AvatarIn, AvatarOut
from ..service import avatar_url

router = APIRouter()
MAX_AVATAR_BYTES = 600 * 1024


@router.put("/me/avatar", response_model=AvatarOut, dependencies=[Depends(rate_limit("avatar", 20, 60, by="token"))])
def put_avatar(body: AvatarIn, p: Participant = Depends(current_participant), db: Session = Depends(get_session)):
    """JSON {data_url: data:image/(jpeg|png|webp);base64,...}, до 600 КБ после декодирования."""
    try:
        declared, raw = images.decode_data_url(body.data_url)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    if declared not in images.ALLOWED:
        raise HTTPException(415, "only image/jpeg, image/png, image/webp are allowed")
    if len(raw) > MAX_AVATAR_BYTES:
        raise HTTPException(413, "avatar is too large (max 600 KB)")
    ctype = images.sniff(raw)
    if ctype is None or ctype != declared:
        raise HTTPException(415, "file content does not match an allowed image type")
    av = db.get(ParticipantAvatar, p.id)
    version = (p.avatar_version or 0) + 1
    if av is None:
        db.add(ParticipantAvatar(participant_id=p.id, content_type=ctype, data=raw, version=version))
    else:
        av.content_type, av.data, av.version = ctype, raw, version
    p.avatar_version = version
    db.commit()
    return AvatarOut(avatar_url=avatar_url(p))


@router.delete("/me/avatar", response_model=AvatarOut, dependencies=[Depends(rate_limit("avatar", 20, 60, by="token"))])
def delete_avatar(p: Participant = Depends(current_participant), db: Session = Depends(get_session)):
    av = db.get(ParticipantAvatar, p.id)
    if av is not None:
        db.delete(av)
    p.avatar_version = None
    db.commit()
    return AvatarOut(avatar_url=None)


@router.get("/participants/{participant_id}/avatar")
def get_avatar(participant_id: uuid.UUID, db: Session = Depends(get_session)):
    av = db.get(ParticipantAvatar, participant_id)
    if av is None:
        raise HTTPException(404, "no avatar")
    return Response(content=av.data, media_type=av.content_type,
                    headers={"Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff"})
