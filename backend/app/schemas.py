import re
import uuid
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

Goal = Literal["team", "job", "hire", "cofounder", "mentor", "mentee", "partners", "networking"]
ALL_GOALS = ["team", "job", "hire", "cofounder", "mentor", "mentee", "partners", "networking"]
Theme = Literal["glass", "minimal", "badge"]
Scenario = Literal["hackathon", "jobfair", "conference", "custom"]

# пресеты весов (mutual, interest, goal)
PRESETS: dict[str, tuple[float, float, float]] = {
    "hackathon": (0.50, 0.15, 0.35),
    "jobfair": (0.45, 0.10, 0.45),
    "conference": (0.55, 0.20, 0.25),
}
_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")
_LOGO = re.compile(r"^(data:image/(png|jpeg|webp|svg\+xml);base64,|https://)")
_FIELD_ID = re.compile(r"^[a-z][a-z0-9_]{0,29}$")


class Weights(BaseModel):
    mutual: float = Field(default=0.55, ge=0, le=1)
    interest: float = Field(default=0.20, ge=0, le=1)
    goal: float = Field(default=0.25, ge=0, le=1)

    def as_tuple(self) -> tuple[float, float, float]:
        return (self.mutual, self.interest, self.goal)


class Modules(BaseModel):
    badge: bool = True
    materials: bool = True
    telegram: bool = False
    sponsor_report: bool = False
    github: bool = False


class FormField(BaseModel):
    id: str
    label: str = Field(min_length=1, max_length=80)
    type: Literal["text", "select"] = "text"
    options: list[str] = Field(default_factory=list)
    required: bool = False

    @field_validator("id")
    @classmethod
    def _id(cls, v):
        if not _FIELD_ID.match(v):
            raise ValueError("field id must match ^[a-z][a-z0-9_]{0,29}$")
        return v

    @model_validator(mode="after")
    def _options(self):
        if self.type == "select":
            if not 1 <= len(self.options) <= 20:
                raise ValueError("select needs 1..20 options")
            if any(not 1 <= len(o) <= 40 for o in self.options):
                raise ValueError("option length must be 1..40")
        elif self.options:
            raise ValueError("text field must have no options")
        return self


class EventConfig(BaseModel):
    theme: Theme = "minimal"
    accent: str = "#2f8cff"
    logo: Optional[str] = Field(default=None, max_length=300_000)
    tagline: Optional[str] = Field(default=None, max_length=140)
    scenario: Scenario = "conference"
    weights: Weights = Field(default_factory=Weights)
    goals: list[Goal] = Field(default_factory=lambda: list(ALL_GOALS))
    fields: list[FormField] = Field(default_factory=list, max_length=8)
    modules: Modules = Field(default_factory=Modules)

    @field_validator("accent")
    @classmethod
    def _accent(cls, v):
        if not _COLOR.match(v):
            raise ValueError("accent must be #rrggbb")
        return v

    @field_validator("logo")
    @classmethod
    def _logo(cls, v):
        if v is not None and not _LOGO.match(v):
            raise ValueError("logo must be a data:image base64 URI or https URL")
        return v

    @field_validator("goals")
    @classmethod
    def _goals(cls, v):
        if not v:
            raise ValueError("goals must not be empty")
        if len(set(v)) != len(v):
            raise ValueError("goals must be unique")
        return v

    @model_validator(mode="after")
    def _check(self):
        ids = [f.id for f in self.fields]
        if len(set(ids)) != len(ids):
            raise ValueError("duplicate field ids")
        if self.scenario == "custom" and sum(self.weights.as_tuple()) <= 0:
            raise ValueError("custom weights must have positive sum")
        return self


def default_config() -> dict:
    return EventConfig().model_dump()


def normalize_config(cfg: EventConfig) -> EventConfig:
    """Пресет перезаписывает веса; custom нормируется к сумме 1."""
    if cfg.scenario in PRESETS:
        w = PRESETS[cfg.scenario]
    else:
        raw = cfg.weights.as_tuple()
        t = sum(raw)
        w = tuple(x / t for x in raw)
    out = cfg.model_copy(deep=True)
    out.weights = Weights(mutual=round(w[0], 6), interest=round(w[1], 6), goal=round(w[2], 6))
    return out


def load_config(raw: Optional[dict]) -> EventConfig:
    """Конфиг из БД; пустой/неполный/битый -> значения по умолчанию."""
    try:
        return EventConfig.model_validate(raw or {})
    except Exception:
        return EventConfig()


class EventCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    slug: Optional[str] = Field(default=None, min_length=1, max_length=100, pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_-]*$")


class EventOut(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
    participants_count: int
    config: EventConfig = Field(default_factory=EventConfig)


class EventCreated(EventOut):
    admin_token: str


class EventUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    config: EventConfig


class AdminStats(BaseModel):
    participants: int
    likes: int
    matches: int


class AdminParticipant(BaseModel):
    id: uuid.UUID
    name: str
    role: str


class AdminOut(BaseModel):
    event: EventOut
    stats: AdminStats
    participants: list[AdminParticipant]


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
    answers: dict[str, str] = Field(default_factory=dict)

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
    answers: dict[str, str] = Field(default_factory=dict)


class JoinOut(BaseModel):
    participant: PublicProfile
    contacts: Contacts
    token: str


class MeOut(BaseModel):
    participant: PublicProfile
    contacts: Contacts
    event: EventOut


class Breakdown(BaseModel):
    mutual: float
    interest: float
    goal: float


class Recommendation(BaseModel):
    participant: PublicProfile
    score: float
    breakdown: Breakdown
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


class PreviewIn(BaseModel):
    config: EventConfig
    participant_id: Optional[uuid.UUID] = None
    limit: int = Field(default=5, ge=1, le=10)


class PreviewOut(BaseModel):
    viewer: Optional[PublicProfile] = None
    recommendations: list[Recommendation] = Field(default_factory=list)
