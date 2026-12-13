import re
import uuid
from datetime import date, datetime
from typing import Annotated, Literal, Optional, Union

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

Goal = Literal["team", "job", "hire", "cofounder", "investor_seek", "investor", "mentor", "mentee",
               "partners", "networking", "other"]
ALL_GOALS = ["team", "job", "hire", "cofounder", "investor_seek", "investor", "mentor", "mentee",
             "partners", "networking", "other"]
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
    public_participants: bool = True  # список участников на публичной странице события



class FormField(BaseModel):
    id: str
    label: str = Field(min_length=1, max_length=80)
    type: Literal["text", "select"] = "text"
    options: list[str] = Field(default_factory=list)
    required: bool = False
    allow_other: bool = True  # select: можно вписать своё значение (options — подсказки)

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


class Certificate(BaseModel):
    enabled: bool = True
    title: str = Field(default="Сертификат участника", min_length=1, max_length=80)
    signer: str = Field(default="Оргкомитет", max_length=80)


_CARD_IMG = re.compile(r"^data:image/(png|jpeg|webp);base64,")


class CardDesign(BaseModel):
    material: Literal["metal", "matte", "glossy", "holo", "glass", "carbon"] = "metal"
    base: str = "#1b2a45"
    text_color: str = "#ffffff"
    image: Optional[str] = Field(default=None, max_length=600_000)
    image_opacity: float = Field(default=1.0, ge=0, le=1)
    title: Optional[str] = Field(default=None, min_length=1, max_length=40)
    subtitle: Optional[str] = Field(default=None, max_length=60)
    font: Literal["unbounded", "rubik", "inter", "mono", "serif"] = "unbounded"
    layout: Literal["classic", "centered", "minimal", "image"] = "classic"

    @field_validator("base", "text_color")
    @classmethod
    def _color(cls, v):
        if not _COLOR.match(v):
            raise ValueError("color must be #rrggbb")
        return v

    @field_validator("image")
    @classmethod
    def _image(cls, v):
        if v is not None and not _CARD_IMG.match(v):
            raise ValueError("image must be a data:image/(png|jpeg|webp);base64 URI")
        return v


class ProgramItem(BaseModel):
    time: str = Field(default="", max_length=20)
    title: str = Field(min_length=1, max_length=140)
    speaker: Optional[str] = Field(default=None, max_length=80)
    note: Optional[str] = Field(default=None, max_length=200)

    @field_validator("time", "title", "speaker", "note", mode="before")
    @classmethod
    def _strip(cls, v):
        return v.strip() if isinstance(v, str) else v


class Winner(BaseModel):
    place: Literal[1, 2, 3]
    team: str = Field(min_length=1, max_length=80)
    project: Optional[str] = Field(default=None, max_length=140)
    members: Optional[str] = Field(default=None, max_length=200)
    prize: Optional[str] = Field(default=None, max_length=80)

    @field_validator("team", "project", "members", "prize", mode="before")
    @classmethod
    def _strip(cls, v):
        if isinstance(v, str):
            v = v.strip()
        return v

    @field_validator("project", "members", "prize")
    @classmethod
    def _blank_to_none(cls, v):
        return v or None


# ---------- Конструктор публичной страницы события ----------
_BLOCK_ID = re.compile(r"^[A-Za-z0-9_-]{1,40}$")
_COUNTDOWN = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$")


def _https_url(v: str) -> str:
    v = v.strip()
    if not v.startswith("https://") or len(v) <= len("https://") or any(c.isspace() for c in v):
        raise ValueError("url must be an https:// URL without spaces")
    return v


def _uuid_str(v: str) -> str:
    try:
        return str(uuid.UUID(v))
    except (ValueError, AttributeError, TypeError):
        raise ValueError("photo_id must be a UUID")


class _BlockBase(BaseModel):
    id: str
    hidden: bool = False
    title: Optional[str] = Field(default=None, max_length=80)

    @field_validator("id")
    @classmethod
    def _id(cls, v):
        if not _BLOCK_ID.match(v):
            raise ValueError("block id must match ^[A-Za-z0-9_-]{1,40}$")
        return v

    @field_validator("title", mode="before")
    @classmethod
    def _title(cls, v):
        if isinstance(v, str):
            v = v.strip()
            return v or None
        return v


class HeroBlock(_BlockBase):
    type: Literal["hero"]


class GalleryBlock(_BlockBase):
    type: Literal["gallery"]


class MediaButtonBlock(_BlockBase):
    type: Literal["media_button"]


class ProgramBlock(_BlockBase):
    type: Literal["program"]


class WinnersBlock(_BlockBase):
    type: Literal["winners"]


class MaterialsBlock(_BlockBase):
    type: Literal["materials"]


class ParticipantsBlock(_BlockBase):
    type: Literal["participants"]


class CtaBlock(_BlockBase):
    type: Literal["cta"]


class TextBlock(_BlockBase):
    type: Literal["text"]
    body: str = Field(min_length=1, max_length=4000)
    align: Literal["left", "center"] = "left"


class VideoBlock(_BlockBase):
    type: Literal["video"]
    url: str = Field(max_length=500)
    caption: Optional[str] = Field(default=None, max_length=140)

    @field_validator("url")
    @classmethod
    def _url(cls, v):
        return _https_url(v)

    @field_validator("caption", mode="before")
    @classmethod
    def _cap(cls, v):
        if isinstance(v, str):
            v = v.strip()
            return v or None
        return v


class ImageBlock(_BlockBase):
    type: Literal["image"]
    photo_id: Optional[str] = None
    url: Optional[str] = Field(default=None, max_length=500)
    caption: Optional[str] = Field(default=None, max_length=140)

    @field_validator("photo_id", "url", "caption", mode="before")
    @classmethod
    def _blank(cls, v):
        if isinstance(v, str):
            v = v.strip()
            return v or None
        return v

    @field_validator("photo_id")
    @classmethod
    def _pid(cls, v):
        return None if v is None else _uuid_str(v)

    @field_validator("url")
    @classmethod
    def _url(cls, v):
        return None if v is None else _https_url(v)

    @model_validator(mode="after")
    def _one(self):
        if not self.photo_id and not self.url:
            raise ValueError("image block needs photo_id or url")
        return self


class ButtonBlock(_BlockBase):
    type: Literal["button"]
    label: str = Field(min_length=1, max_length=40)
    url: str = Field(max_length=500)
    style: Literal["primary", "ghost"] = "primary"

    @field_validator("label", mode="before")
    @classmethod
    def _label(cls, v):
        return v.strip() if isinstance(v, str) else v

    @field_validator("url")
    @classmethod
    def _url(cls, v):
        return _https_url(v)


class CountdownBlock(_BlockBase):
    type: Literal["countdown"]
    target: str
    label: Optional[str] = Field(default=None, max_length=60)

    @field_validator("target")
    @classmethod
    def _target(cls, v):
        v = v.strip()
        if not _COUNTDOWN.match(v):
            raise ValueError("target must be YYYY-MM-DDTHH:MM")
        try:
            datetime.fromisoformat(v)
        except ValueError:
            raise ValueError("target must be a valid datetime")
        return v

    @field_validator("label", mode="before")
    @classmethod
    def _label(cls, v):
        if isinstance(v, str):
            v = v.strip()
            return v or None
        return v


class FaqItem(BaseModel):
    q: str = Field(min_length=1, max_length=140)
    a: str = Field(min_length=1, max_length=1000)

    @field_validator("q", "a", mode="before")
    @classmethod
    def _strip(cls, v):
        return v.strip() if isinstance(v, str) else v


class FaqBlock(_BlockBase):
    type: Literal["faq"]
    items: list[FaqItem] = Field(default_factory=list, max_length=20)


class PartnerItem(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    logo_url: Optional[str] = Field(default=None, max_length=500)
    photo_id: Optional[str] = None
    url: Optional[str] = Field(default=None, max_length=500)

    @field_validator("name", "logo_url", "photo_id", "url", mode="before")
    @classmethod
    def _strip(cls, v):
        if isinstance(v, str):
            v = v.strip()
        return v

    @field_validator("logo_url", "photo_id", "url", mode="before")
    @classmethod
    def _blank(cls, v):
        return v or None

    @field_validator("logo_url", "url")
    @classmethod
    def _https(cls, v):
        return None if v is None else _https_url(v)

    @field_validator("photo_id")
    @classmethod
    def _pid(cls, v):
        return None if v is None else _uuid_str(v)


class PartnersBlock(_BlockBase):
    type: Literal["partners"]
    items: list[PartnerItem] = Field(default_factory=list, max_length=24)


class MapBlock(_BlockBase):
    """Кнопка «Карта мероприятия» на странице события."""
    type: Literal["map"]


HubBlock = Annotated[
    Union[
        MapBlock, HeroBlock, GalleryBlock, MediaButtonBlock, ProgramBlock, WinnersBlock, MaterialsBlock, ParticipantsBlock, CtaBlock,
        TextBlock, VideoBlock, ImageBlock, ButtonBlock, CountdownBlock, FaqBlock, PartnersBlock,
    ],
    Field(discriminator="type"),
]
_SINGLETON_TYPES = {"hero", "gallery", "media_button", "program", "winners", "materials", "participants", "cta", "map"}


def _opt_hex(v):
    if isinstance(v, str):
        v = v.strip()
        v = v or None
    if v is not None and not _COLOR.match(v):
        raise ValueError("color must be #rrggbb")
    return v


class HubStyle(BaseModel):
    bg: Optional[str] = None
    bg2: Optional[str] = None
    accent2: Optional[str] = None
    text: Optional[str] = None
    card: Literal["glass", "solid", "outline"] = "glass"
    radius: Literal["sm", "md", "lg"] = "lg"
    font: Literal["default", "rounded", "serif"] = "default"

    @field_validator("bg", "bg2", "accent2", "text", mode="before")
    @classmethod
    def _hex(cls, v):
        return _opt_hex(v)


class EventConfig(BaseModel):
    card_design: CardDesign = Field(default_factory=CardDesign)
    phase: Literal["live", "finished"] = "live"
    certificate: Certificate = Field(default_factory=Certificate)
    theme: Theme = "minimal"
    accent: str = "#2f8cff"
    logo: Optional[str] = Field(default=None, max_length=300_000)
    tagline: Optional[str] = Field(default=None, max_length=140)
    date_text: Optional[str] = Field(default=None, max_length=80)
    place: Optional[str] = Field(default=None, max_length=140)
    event_date: Optional[str] = Field(default=None, max_length=10)  # ISO YYYY-MM-DD, для подсветки «Сейчас» в программе
    media_url: Optional[str] = Field(default=None, max_length=500)  # ссылка на диск/альбом (https)
    media_label: Optional[str] = Field(default=None, max_length=60)
    winners: list[Winner] = Field(default_factory=list, max_length=3)
    program: list[ProgramItem] = Field(default_factory=list, max_length=40)
    scenario: Scenario = "conference"
    weights: Weights = Field(default_factory=Weights)
    goals: list[Goal] = Field(default_factory=lambda: list(ALL_GOALS))
    fields: list[FormField] = Field(default_factory=list, max_length=8)
    modules: Modules = Field(default_factory=Modules)
    max_participants: int = Field(default=1000, ge=1, le=10000)
    hub_blocks: Optional[list[HubBlock]] = Field(default=None, max_length=30)  # None = раскладка по умолчанию
    hub_style: Optional[HubStyle] = None

    @field_validator("hub_blocks")
    @classmethod
    def _hub_blocks(cls, v):
        if v is None:
            return v
        ids = [b.id for b in v]
        if len(set(ids)) != len(ids):
            raise ValueError("duplicate hub block ids")
        types = [b.type for b in v if b.type in _SINGLETON_TYPES]
        if len(set(types)) != len(types):
            raise ValueError("built-in hub blocks may appear at most once")
        return v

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

    @field_validator("event_date", "media_url", "media_label", mode="before")
    @classmethod
    def _blank_to_none(cls, v):
        if isinstance(v, str):
            v = v.strip()
            return v or None
        return v

    @field_validator("event_date")
    @classmethod
    def _event_date(cls, v):
        if v is not None:
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
                raise ValueError("event_date must be YYYY-MM-DD")
            try:
                date.fromisoformat(v)
            except ValueError:
                raise ValueError("event_date must be a valid date")
        return v

    @field_validator("media_url")
    @classmethod
    def _media_url(cls, v):
        if v is not None and (not v.startswith("https://") or len(v) <= len("https://") or any(c.isspace() for c in v)):
            raise ValueError("media_url must be an https:// URL")
        return v

    @field_validator("winners")
    @classmethod
    def _winners(cls, v):
        places = [w.place for w in v]
        if len(set(places)) != len(places):
            raise ValueError("winner places must be unique")
        return sorted(v, key=lambda w: w.place)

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
    telegram_bot: Optional[str] = None  # username бота для входа через Telegram (None — бот не настроен)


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


_TG_RE = re.compile(r"^(https?://(www\.)?t\.me/)?@?\w{1,64}$")
_GH_RE = re.compile(r"^(https?://(www\.)?github\.com/)?@?[\w.-]{1,100}$")
_LI_RE = re.compile(r"^(https?://)?([\w-]+\.)?linkedin\.com(/[^\s<>\"']*)?$", re.I)
_EMAIL_RE = re.compile(r"^[^\s@<>\"']+@[^\s@<>\"']+\.[^\s@<>\"']{2,}$")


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

    @field_validator("telegram")
    @classmethod
    def _telegram(cls, v):
        if v is not None and not _TG_RE.match(v):
            raise ValueError("telegram: укажите @username (буквы, цифры, _) или ссылку t.me/username")
        return v

    @field_validator("github")
    @classmethod
    def _github(cls, v):
        if v is not None and not _GH_RE.match(v):
            raise ValueError("github: укажите username (буквы, цифры, - и _) или ссылку github.com/username")
        return v

    @field_validator("linkedin")
    @classmethod
    def _linkedin(cls, v):
        if v is not None and not _LI_RE.match(v):
            raise ValueError("linkedin: укажите ссылку на профиль на linkedin.com")
        return v

    @field_validator("email")
    @classmethod
    def _email(cls, v):
        if v is not None and not _EMAIL_RE.match(v):
            raise ValueError("email: проверьте формат адреса")
        return v

    def any_filled(self) -> bool:
        return any(v for v in self.model_dump().values())


Level = Literal["student", "junior", "middle", "senior", "lead", "founder"]
WorkFormat = Literal["offline", "online", "hybrid"]


class ParticipantCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    role: str = Field(default="", max_length=80)
    offer: str = Field(min_length=3, max_length=500)
    seek: str = Field(min_length=3, max_length=500)
    interests: list[str] = Field(default_factory=list, max_length=10)
    goal: Goal
    goal_text: Optional[str] = Field(default=None, max_length=80)  # своя цель, обязательна при goal == "other"
    contacts: Contacts
    answers: dict[str, str] = Field(default_factory=dict)
    # --- необязательные поля анкеты (повышают точность подбора) ---
    level: Optional[Level] = None
    skills: list[str] = Field(default_factory=list, max_length=12)
    languages: list[str] = Field(default_factory=list, max_length=5)
    work_format: Optional[WorkFormat] = None
    bio: Optional[str] = Field(default=None, max_length=280)

    @field_validator("skills", "languages")
    @classmethod
    def _tags(cls, v, info):
        limit = 30 if info.field_name == "skills" else 20
        out, seen = [], set()
        for s in v:
            s = (s or "").strip()
            if len(s) > limit:
                raise ValueError(f"{info.field_name}: item too long (max {limit})")
            if info.field_name == "languages" and s.lower() in ("kk", "ru", "en"):
                s = s.lower()
            if s and s.lower() not in seen:
                seen.add(s.lower())
                out.append(s)
        return out

    @field_validator("bio")
    @classmethod
    def _bio(cls, v):
        v = (v or "").strip()
        return v or None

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
        gt = (self.goal_text or "").strip()
        if self.goal == "other":
            if not gt:
                raise ValueError("goal_text is required when goal is 'other'")
            self.goal_text = gt
        else:
            self.goal_text = None
        return self


class PublicProfile(BaseModel):
    id: uuid.UUID
    name: str
    role: str
    offer: str
    seek: str
    interests: list[str]
    goal: str
    goal_text: Optional[str] = None
    answers: dict[str, str] = Field(default_factory=dict)
    level: Optional[str] = None
    skills: list[str] = Field(default_factory=list)
    languages: list[str] = Field(default_factory=list)
    work_format: Optional[str] = None
    bio: Optional[str] = None
    avatar_url: Optional[str] = None  # относительный URL: /participants/{id}/avatar?v=N


class JoinOut(BaseModel):
    participant: PublicProfile
    contacts: Contacts
    token: str
    card_code: str


class TelegramLoginIn(BaseModel):
    code: str = Field(min_length=1, max_length=64)


class TelegramLoginOut(BaseModel):
    token: str
    participant_id: uuid.UUID
    slug: str
    name: str


class MeOut(BaseModel):
    participant: PublicProfile
    contacts: Contacts
    event: EventOut
    card_code: str
    telegram_link: Optional[str] = None
    telegram_connected: bool = False
    telegram_login_link: Optional[str] = None


class Breakdown(BaseModel):
    mutual: float
    interest: float
    goal: float


class Factor(BaseModel):
    key: str  # mutual | interest | goal | skills | level | format | answers
    label: str
    score: float  # 0..1
    weight: float  # 0..1, нормирован по присутствующим факторам (сумма = 1)
    detail: Optional[str] = None


class Recommendation(BaseModel):
    participant: PublicProfile
    score: float
    percent: int = 0  # round(100 * score)
    factors: list[Factor] = Field(default_factory=list)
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


MaterialKind = Literal["photo", "video", "slides", "link"]


class MaterialIn(BaseModel):
    kind: MaterialKind
    title: str = Field(min_length=1, max_length=120)
    url: str = Field(max_length=1000)

    @field_validator("title", "url", mode="before")
    @classmethod
    def _strip(cls, v):
        return v.strip() if isinstance(v, str) else v

    @field_validator("url")
    @classmethod
    def _https(cls, v):
        if not v.startswith("https://") or len(v) <= len("https://"):
            raise ValueError("url must start with https://")
        return v


class MaterialOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    kind: MaterialKind
    title: str
    url: str
    created_at: datetime


class CardOut(BaseModel):
    code: str
    participant: PublicProfile
    event: EventOut
    relation: Literal["anonymous", "none", "liked", "matched", "self"]
    contacts: Optional[Contacts] = None
    materials: list[MaterialOut] = Field(default_factory=list)
    matches: list[MatchOut] = Field(default_factory=list)


class HubParticipant(BaseModel):
    name: str
    role: str
    interests: list[str]
    card_code: Optional[str] = None
    # для гостевого просмотра без регистрации; контакты здесь не отдаются никогда
    avatar_url: Optional[str] = None
    goal: Optional[str] = None
    goal_text: Optional[str] = None
    level: Optional[str] = None


class PhotoOut(BaseModel):
    id: uuid.UUID
    url: str  # относительный путь: /events/{slug}/photos/{id}
    caption: Optional[str] = None
    width: Optional[int] = None
    height: Optional[int] = None


class PhotoIn(BaseModel):
    data_url: str = Field(max_length=2_300_000)
    caption: Optional[str] = Field(default=None, max_length=140)

    @field_validator("caption", mode="before")
    @classmethod
    def _cap(cls, v):
        if isinstance(v, str):
            v = v.strip()
            return v or None
        return v


class AvatarIn(BaseModel):
    data_url: str = Field(max_length=900_000)  # ≤ 600 КБ после декодирования base64 (проверяется в роуте)


class AvatarOut(BaseModel):
    avatar_url: Optional[str] = None


class PhotoPatch(BaseModel):
    caption: Optional[str] = Field(default=None, max_length=140)
    position: Optional[int] = Field(default=None, ge=0, le=1000)

    @field_validator("caption", mode="before")
    @classmethod
    def _cap(cls, v):
        return v.strip() if isinstance(v, str) else v


class HubOut(BaseModel):
    event: EventOut
    participants_count: int
    participants: Optional[list[HubParticipant]] = None  # None, если организатор скрыл список
    materials: list[MaterialOut] = Field(default_factory=list)
    photos: list[PhotoOut] = Field(default_factory=list)


class CardLink(BaseModel):
    participant_id: uuid.UUID
    name: str
    role: str
    card_code: str


class PreviewIn(BaseModel):
    config: EventConfig
    participant_id: Optional[uuid.UUID] = None
    limit: int = Field(default=5, ge=1, le=10)


class PreviewOut(BaseModel):
    viewer: Optional[PublicProfile] = None
    recommendations: list[Recommendation] = Field(default_factory=list)
