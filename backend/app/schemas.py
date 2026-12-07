import uuid
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

Goal = Literal["team", "job", "hire", "cofounder", "mentor", "mentee", "partners", "networking"]


class EventCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    slug: Optional[str] = Field(default=None, min_length=1, max_length=100, pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_-]*$")


class EventOut(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
    participants_count: int


class Contacts(BaseModel):
    telegram: Optional[str] = Field(default=None, max_length=200)
    linkedin: Optional[str] = Field(default=None, max_length=300)
    github: Optional[str] = Field(default=None, max_length=200)
    email: Optional[str] = Field(default=None, max_length=200)

    @field_validator("*", mode="before")
    @classmethod
    def _blank_to_none(cls, v):
        if isinstance(v, str):
            v = v.strip()
            return v or None
        return v

    def any_filled(self) -> bool:
        return any(v for v in self.model_dump().values())


class ParticipantCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    role: str = Field(default="", max_length=80)
    offer: str = Field(min_length=3, max_length=500)
    seek: str = Field(min_length=3, max_length=500)
    interests: list[str] = Field(default_factory=list, max_length=10)
    goal: Goal
    contacts: Contacts

    @field_validator("interests")
    @classmethod
    def _interests(cls, v):
        out = []
        for s in v:
            s = s.strip()
            if len(s) > 40:
                raise ValueError("interest too long (max 40)")
            if s:
                out.append(s)
        return out

    @model_validator(mode="after")
    def _contacts_required(self):
        if not self.contacts.any_filled():
            raise ValueError("at least one contact is required")
        return self


class PublicProfile(BaseModel):
    id: uuid.UUID
    name: str
    role: str
    offer: str
    seek: str
    interests: list[str]
    goal: str


class JoinOut(BaseModel):
    participant: PublicProfile
    contacts: Contacts
    token: str


class MeOut(BaseModel):
    participant: PublicProfile
    contacts: Contacts
    event: EventOut


class Recommendation(BaseModel):
    participant: PublicProfile
    score: float
    reason: str
    icebreaker: str


class LikeIn(BaseModel):
    target_id: uuid.UUID
    action: Literal["like", "skip"]


class MatchOut(BaseModel):
    participant: PublicProfile
    contacts: Contacts


class LikeOut(BaseModel):
    matched: bool
    match: Optional[MatchOut] = None
