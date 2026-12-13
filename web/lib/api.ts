// Типы и клиент API SmartMeet (контракт: docs/API.md, docs/ORGANIZER.md)
import { DEFAULT_CARD_DESIGN, DEFAULT_CONFIG, PRESETS, applyScenario, normalizeWeights, withDefaults } from "./config";

export type Goal =
  | "team"
  | "job"
  | "hire"
  | "cofounder"
  | "investor_seek"
  | "investor"
  | "mentor"
  | "mentee"
  | "partners"
  | "networking"
  | "other";

export const GOAL_LABELS: Record<Goal, string> = {
  team: "Ищу команду или людей в команду",
  job: "Ищу работу или стажировку",
  hire: "Нанимаю",
  cofounder: "Ищу кофаундера",
  investor_seek: "Ищу инвестора",
  investor: "Инвестирую в стартапы",
  mentor: "Хочу быть ментором",
  mentee: "Ищу ментора",
  partners: "Ищу партнёров или клиентов",
  networking: "Просто знакомлюсь",
  other: "Другое (впишу своё)",
};

export type Theme = "glass" | "minimal" | "badge";
export type Scenario = "hackathon" | "jobfair" | "conference" | "custom";

export interface Weights {
  mutual: number;
  interest: number;
  goal: number;
}

export interface FormField {
  id: string;
  label: string;
  type: "text" | "select";
  options: string[];
  required: boolean;
  allow_other?: boolean; // select: можно вписать своё значение; отсутствует = true
}

export interface Modules {
  badge: boolean;
  materials: boolean;
  telegram: boolean;
  sponsor_report: boolean;
  github: boolean;
  public_participants: boolean;
}

export type Phase = "live" | "finished";

export interface CertificateConfig {
  enabled: boolean;
  title: string;
  signer: string;
}

export type CardMaterial = "metal" | "matte" | "glossy" | "holo" | "glass" | "carbon";
export type CardFont = "unbounded" | "rubik" | "inter" | "mono" | "serif";
export type CardLayout = "classic" | "centered" | "minimal" | "image";

export interface CardDesign {
  material: CardMaterial;
  base: string;
  text_color: string;
  image: string | null;
  image_opacity: number;
  title: string | null;
  subtitle: string | null;
  font: CardFont;
  layout: CardLayout;
}

export interface ProgramItem {
  time: string;
  title: string;
  speaker: string | null;
  note: string | null;
}

export interface Winner {
  place: 1 | 2 | 3;
  team: string;
  project: string | null;
  members: string | null;
  prize: string | null;
}

// ---- конструктор публичной страницы события ----
interface HubBlockBase { id: string; hidden?: boolean; title?: string | null }
export type HubBuiltinType = "hero" | "gallery" | "media_button" | "program" | "winners" | "materials" | "participants" | "cta" | "map";
export interface FaqItem { q: string; a: string }
export interface PartnerItem { name: string; logo_url?: string | null; photo_id?: string | null; url?: string | null }
export type HubBlock =
  | (HubBlockBase & { type: HubBuiltinType })
  | (HubBlockBase & { type: "text"; body: string; align?: "left" | "center" })
  | (HubBlockBase & { type: "video"; url: string; caption?: string | null })
  | (HubBlockBase & { type: "image"; photo_id?: string | null; url?: string | null; caption?: string | null })
  | (HubBlockBase & { type: "button"; label: string; url: string; style?: "primary" | "ghost" })
  | (HubBlockBase & { type: "countdown"; target: string; label?: string | null })
  | (HubBlockBase & { type: "faq"; items: FaqItem[] })
  | (HubBlockBase & { type: "partners"; items: PartnerItem[] });
export type HubBlockType = HubBlock["type"];

export type HubCardStyle = "glass" | "solid" | "outline";
export type HubRadius = "sm" | "md" | "lg";
export type HubFont = "default" | "rounded" | "serif";
export interface HubStyle {
  bg: string | null;
  bg2: string | null;
  accent2: string | null;
  text: string | null;
  card: HubCardStyle;
  radius: HubRadius;
  font: HubFont;
}

export interface EventConfig {
  card_design: CardDesign;
  phase: Phase;
  certificate: CertificateConfig;
  theme: Theme;
  accent: string;
  logo: string | null;
  tagline: string | null;
  date_text: string | null;
  place: string | null;
  event_date: string | null;
  media_url: string | null;
  media_label: string | null;
  winners: Winner[];
  program: ProgramItem[];
  scenario: Scenario;
  weights: Weights;
  goals: Goal[];
  fields: FormField[];
  modules: Modules;
  hub_blocks: HubBlock[] | null; // null = раскладка по умолчанию
  hub_style: HubStyle | null;
}

export interface EventInfo {
  id: string;
  slug: string;
  name: string;
  participants_count: number;
  config: EventConfig;
  telegram_bot?: string | null; // username бота для входа через Telegram (null — бот не настроен)
}

export interface AdminStats {
  participants: number;
  likes: number;
  matches: number;
}

export interface AdminParticipant {
  id: string;
  name: string;
  role: string;
}

export interface AdminData {
  event: EventInfo;
  stats: AdminStats;
  participants: AdminParticipant[];
}

export interface Breakdown {
  mutual: number;
  interest: number;
  goal: number;
}

export interface PreviewResponse {
  viewer: PublicProfile | null;
  recommendations: Recommendation[];
}

export interface PublicProfile {
  id: string;
  name: string;
  role: string;
  offer: string;
  seek: string;
  interests: string[];
  goal: Goal;
  goal_text?: string | null;
  answers?: Record<string, string>;
  // необязательные поля анкеты (старые участники приходят без них)
  level?: Level | null;
  skills?: string[];
  languages?: string[];
  work_format?: WorkFormat | null;
  bio?: string | null;
  /** Относительный URL аватарки (/participants/{id}/avatar?v=N) или data: в демо; для отображения — avatarSrc() */
  avatar_url?: string | null;
}

export type Level = "student" | "junior" | "middle" | "senior" | "lead" | "founder";
export type WorkFormat = "offline" | "online" | "hybrid";
export const LEVEL_LABELS: Record<Level, string> = {
  student: "Студент", junior: "Junior", middle: "Middle", senior: "Senior", lead: "Lead", founder: "Основатель",
};
export const FORMAT_LABELS: Record<WorkFormat, string> = { offline: "Офлайн", online: "Онлайн", hybrid: "Гибрид" };
export const LANG_LABELS: Record<string, string> = { kk: "Қазақша", ru: "Русский", en: "English" };

export interface Contacts {
  telegram?: string | null;
  linkedin?: string | null;
  github?: string | null;
  email?: string | null;
}

export interface JoinRequest {
  name: string;
  role: string;
  offer: string;
  seek: string;
  interests: string[];
  goal: Goal;
  goal_text?: string | null;
  answers?: Record<string, string>;
  level?: Level | null;
  skills?: string[];
  languages?: string[];
  work_format?: WorkFormat | null;
  bio?: string | null;
  contacts: Contacts;
}

export interface JoinResponse {
  participant: PublicProfile;
  contacts: Contacts;
  token: string;
  card_code: string;
}

export interface MeResponse {
  participant: PublicProfile;
  contacts: Contacts;
  event: EventInfo;
  card_code: string;
  telegram_link?: string | null;
  telegram_connected?: boolean;
  telegram_login_link?: string | null;
}

export interface TelegramLoginResponse {
  token: string;
  participant_id: string;
  slug: string;
  name: string;
}

export type MaterialKind = "photo" | "video" | "slides" | "link";

export interface Material {
  id: string;
  kind: MaterialKind;
  title: string;
  url: string;
  created_at: string;
}

export interface HubParticipant {
  name: string;
  role: string;
  interests: string[];
  card_code: string | null;
  avatar_url?: string | null;
  goal?: Goal | null;
  goal_text?: string | null;
  level?: string | null;
}

export interface Photo {
  id: string;
  url: string; // относительный путь API или data: URL (демо)
  caption: string | null;
  width: number | null;
  height: number | null;
}

export interface HubData {
  event: EventInfo;
  participants_count: number;
  participants: HubParticipant[] | null;
  materials: Material[];
  photos: Photo[];
}

export type Relation = "anonymous" | "none" | "liked" | "matched" | "self";

export interface CardOut {
  code: string;
  participant: PublicProfile;
  event: EventInfo;
  relation: Relation;
  contacts: Contacts | null;
  materials: Material[];
  matches: Match[];
}

export interface CardRow {
  participant_id: string;
  name: string;
  role: string;
  card_code: string;
}

/** Фактор честного процента совпадения (присутствуют только факторы, по которым есть данные у обоих). */
export interface Factor {
  key: "mutual" | "interest" | "goal" | "skills" | "level" | "format" | "answers" | string;
  label: string;
  score: number; // 0..1
  weight: number; // 0..1, сумма по присутствующим = 1
  detail?: string | null;
}

export interface Recommendation {
  participant: PublicProfile;
  score: number;
  percent?: number;
  factors?: Factor[];
  breakdown?: Breakdown;
  reason: string;
  icebreaker: string;
}

export interface Match {
  participant: PublicProfile;
  contacts: Contacts;
}

export type LikeResponse = { matched: false } | { matched: true; match: Match };

export class ApiError extends Error {
  status: number;
  details: string[];
  constructor(status: number, message: string, details: string[] = []) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
export const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

// ---- токен ----
const tokenKey = (slug: string) => `smartmeet:token:${slug}`;

export function getToken(slug: string): string | null {
  try {
    return localStorage.getItem(tokenKey(slug));
  } catch {
    return null;
  }
}
export function setToken(slug: string, token: string) {
  try {
    localStorage.setItem(tokenKey(slug), token);
  } catch {}
}
export function clearToken(slug: string) {
  try {
    localStorage.removeItem(tokenKey(slug));
  } catch {}
}

// ---- токен организатора ----
const adminKey = (slug: string) => `smartmeet:admin:${slug}`;

export function getAdminToken(slug: string): string | null {
  try {
    return localStorage.getItem(adminKey(slug));
  } catch {
    return null;
  }
}
export function setAdminToken(slug: string, token: string) {
  try {
    localStorage.setItem(adminKey(slug), token);
  } catch {}
}
export function clearAdminToken(slug: string) {
  try {
    localStorage.removeItem(adminKey(slug));
  } catch {}
}

// ---- код карты участника (запоминаем после регистрации) ----
const cardKey = (slug: string) => `smartmeet:card:${slug}`;
const cardSlugKey = (code: string) => `smartmeet:cardslug:${code.toUpperCase()}`;

export function getCardCode(slug: string): string | null {
  try {
    return localStorage.getItem(cardKey(slug));
  } catch {
    return null;
  }
}
export function setCardCode(slug: string, code: string) {
  try {
    localStorage.setItem(cardKey(slug), code);
    localStorage.setItem(cardSlugKey(code), slug);
  } catch {}
}

// ---- fetch-обёртка ----
async function request<T>(
  path: string,
  opts: { method?: string; body?: unknown; token?: string | null; adminToken?: string | null; platformKey?: string | null } = {},
): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.token) headers["X-Participant-Token"] = opts.token;
  if (opts.adminToken) headers["X-Admin-Token"] = opts.adminToken;
  if (opts.platformKey) headers["X-Platform-Key"] = opts.platformKey;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: opts.method ?? "GET",
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  } catch {
    throw new ApiError(0, "Не удалось связаться с сервером. Проверьте соединение.");
  }
  if (!res.ok) {
    let detail = "";
    let details: string[] = [];
    try {
      const data = await res.json();
      if (typeof data?.detail === "string") detail = data.detail;
      else if (Array.isArray(data?.detail)) {
        detail = "Проверьте заполнение полей";
        details = data.detail.map((d: { loc?: unknown[]; msg?: string }) => {
          const where = Array.isArray(d?.loc) ? d.loc.filter((x) => x !== "body").join(" → ") : "";
          return [where, d?.msg].filter(Boolean).join(": ");
        });
      }
    } catch {}
    throw new ApiError(res.status, detail || `Ошибка сервера (${res.status})`, details);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

// ---- демо-данные ----
const demoProfiles: PublicProfile[] = [
  { id: "d1", name: "Алия", role: "Data Scientist", offer: "ML-модели, анализ данных, прототипы на Python", seek: "Фронтенд-разработчика в команду на хакатон", interests: ["ML", "EdTech", "NLP"], goal: "team", answers: { track: "AI" } },
  { id: "d2", name: "Арман", role: "Product Manager", offer: "Кастдевы, валидация идей, выход на первых клиентов", seek: "Технического кофаундера для B2B SaaS", interests: ["SaaS", "Fintech", "B2B"], goal: "cofounder", answers: { track: "FinTech" } },
  { id: "d3", name: "Мадина", role: "UX/UI дизайнер", offer: "Дизайн интерфейсов, исследования, дизайн-системы", seek: "Команду с сильным продуктовым треком", interests: ["Дизайн", "Mobile", "AI"], goal: "team", answers: { track: "Cloud" } },
  { id: "d4", name: "Тимур", role: "Backend-разработчик", offer: "Python, FastAPI, PostgreSQL, деплой в облако", seek: "Ментора по архитектуре высоконагруженных систем", interests: ["Backend", "DevOps", "Cloud"], goal: "mentee", answers: { track: "Cloud" } },
  { id: "d5", name: "Дана", role: "HR / Tech Recruiter", offer: "Вакансии и стажировки в IT-компаниях Алматы", seek: "Джунов и мидлов с реальными проектами", interests: ["Hiring", "Карьера"], goal: "hire", answers: {} },
  { id: "d6", name: "Руслан", role: "Engineering Lead", offer: "Разбор архитектуры, код-ревью, карьерные советы", seek: "Талантливых джунов для менторства", interests: ["Backend", "Cloud", "Карьера"], goal: "mentor", answers: { track: "Cloud" } },
  { id: "d7", name: "Ева", role: "Startup Founder", offer: "Пилоты с корпоративными клиентами, выход на рынок", seek: "Технологических партнёров для пилотов", interests: ["B2B", "SaaS", "Fintech"], goal: "partners", answers: { track: "FinTech" } },
  { id: "d8", name: "Алексей", role: "Mobile-разработчик", offer: "React Native, Flutter, публикация в сторах", seek: "Дизайнера и продакта в команду", interests: ["Mobile", "Дизайн", "EdTech"], goal: "team", answers: { track: "AI" } },
];
const demoViewer: PublicProfile = { id: "d0", name: "Дамир", role: "Frontend-разработчик", offer: "React, Next.js, дизайн интерфейсов", seek: "ML-инженера в команду на хакатон", interests: ["AI", "EdTech", "Mobile"], goal: "team", answers: { track: "AI" } };
// [взаимная польза, общие интересы, совпадение целей] для зрителя по умолчанию
const demoBase: Record<string, [number, number, number]> = {
  d1: [0.95, 0.9, 0.5], d2: [0.8, 0.7, 0.3], d3: [0.7, 0.85, 0.95], d4: [0.6, 0.5, 0.6],
  d5: [0.85, 0.2, 1], d6: [0.55, 0.88, 0.4], d7: [0.5, 0.6, 0.85], d8: [0.7, 0.3, 0.25],
};
const demoText: Record<string, [string, string]> = {
  d1: ["Вы ищете ML-инженера в команду, а Алия ищет фронтенд-разработчика — ваши навыки закрывают потребности друг друга.", "Привет! Ты ещё ищешь фронтенд в команду на хакатон?"],
  d2: ["Арман валидирует B2B-идею и ищет технического партнёра, а вы умеете быстро собирать интерфейсы на Next.js.", "Привет! Расскажи про свою B2B-идею — какую боль решаете?"],
  d3: ["Мадина делает дизайн-системы, а вам нужен дизайн для командного проекта. Общий интерес — AI-продукты.", "Привет! Покажешь свои работы по дизайн-системам?"],
  d4: ["Тимур пишет бэкенд на FastAPI, а в вашей команде как раз не хватает серверной части.", "Привет! Ты уже определился с командой на хакатон?"],
  d5: ["Дана ищет разработчиков с реальными проектами — у вас есть опыт, который можно показать.", "Привет! Какие стажировки сейчас открыты у вас?"],
  d6: ["Руслан готов делиться опытом по архитектуре, а у вас как раз есть вопросы по масштабированию.", "Привет! Можно задать пару вопросов по архитектуре?"],
  d7: ["Ева ищет технологических партнёров для пилотов, а вы умеете быстро делать прототипы.", "Привет! Какой пилот вы сейчас запускаете?"],
  d8: ["Алексей собирает мобильную команду и ищет дизайнера — у вас совпадают интересы к EdTech.", "Привет! Что собираетесь делать на хакатоне?"],
};
const demoContacts: Contacts[] = [
  { telegram: "@aliya_ds", github: "aliya-ds", email: "aliya@example.com" },
  { telegram: "@arman_pm", linkedin: "https://linkedin.com/in/arman-pm" },
];

function hash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}
const clamp01 = (x: number) => Math.max(0.02, Math.min(1, x));

/** Локальный подбор для демо и для пустых событий (пример в превью): ранжирует по весам. */
export function sampleRecommendations(weights: Weights, viewerId?: string | null, limit = 8): Recommendation[] {
  const w = normalizeWeights(weights);
  return demoProfiles
    .filter((p) => p.id !== viewerId)
    .map((p) => {
      const [m, i, g] = demoBase[p.id];
      const j = (k: string) => (viewerId && viewerId !== "me" && viewerId !== "d0" ? ((hash(viewerId + p.id + k) % 21) - 10) / 100 : 0);
      const b: Breakdown = { mutual: clamp01(m + j("m")), interest: clamp01(i + j("i")), goal: clamp01(g + j("g")) };
      const score = w.mutual * b.mutual + w.interest * b.interest + w.goal * b.goal;
      return { participant: p, score: Math.round(score * 1000) / 1000, breakdown: b, reason: demoText[p.id][0], icebreaker: demoText[p.id][1] };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

interface DemoState { liked: Set<string>; skipped: Set<string>; matches: Match[]; slug: string }
const demo: DemoState = { liked: new Set(), skipped: new Set(), matches: [], slug: "demo" };
const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));

const DEMO_ADMIN_TOKEN = "demo-admin";
export const DEMO_CARD_CODE = "DEMO2025";
export const DEMO_SELF_CODE = "DEMOME01";
interface DemoEventRec { name: string; config: EventConfig }
const demoKey = (slug: string) => `smartmeet:demo:event:${slug}`;

function demoLoad(slug: string): DemoEventRec {
  try {
    const raw = localStorage.getItem(demoKey(slug));
    if (raw) {
      const r = JSON.parse(raw) as DemoEventRec;
      return { name: r.name, config: withDefaults(r.config) };
    }
  } catch {}
  const name = slug === "demo" ? "KazIT Meetup #5" : `Событие ${slug}`;
  if (slug === "demo") {
    return {
      name,
      config: {
        ...DEFAULT_CONFIG,
        theme: "glass",
        tagline: "14 декабря · Алматы",
        date_text: "14 декабря 2026, 10:00–18:00",
        event_date: "2026-12-14",
        media_url: "https://drive.google.com/drive/folders/demo",
        media_label: null,
        place: "Narxoz University, Алматы",
        program: [
          { time: "10:00", title: "Регистрация и welcome-кофе", speaker: null, note: "Получите бейдж и найдите команду" },
          { time: "10:30", title: "Открытие: AI в Казахстане", speaker: "Кайрат, CTO", note: null },
          { time: "11:15", title: "Воркшоп: RAG за 45 минут", speaker: "Тимур, ML-инженер", note: null },
          { time: "12:30", title: "Старт хакатона, формирование команд", speaker: null, note: null },
          { time: "17:00", title: "Питчи команд", speaker: null, note: null },
          { time: "18:00", title: "Награждение и закрытие", speaker: null, note: null },
        ],
        card_design: { ...DEFAULT_CARD_DESIGN, material: "holo", base: "#0d1b3a", title: "KazIT Meetup", subtitle: "Алматы · 14.12" },
        fields: [{ id: "track", label: "Трек", type: "select", options: ["AI", "FinTech", "Cloud"], required: true }],
        hub_blocks: [
          { id: "hero", type: "hero" },
          { id: "cta", type: "cta" },
          { id: "countdown", type: "countdown", target: "2026-12-14T10:00", label: "До начала митапа" },
          { id: "welcome", type: "text", title: "Добро пожаловать", align: "center", body: "KazIT Meetup — день, когда айтишники Алматы знакомятся, делятся опытом и собирают команды.\n\nСмотрите программу, находите людей через SmartMeet и забирайте фото после мероприятия." },
          { id: "video", type: "video", url: "https://www.youtube.com/watch?v=jNQXAC9IVRw", caption: "Как прошёл прошлый митап" },
          { id: "program", type: "program" },
          { id: "gallery", type: "gallery" },
          { id: "media_button", type: "media_button" },
          { id: "winners", type: "winners" },
          { id: "faq", type: "faq", items: [
            { q: "Нужно ли регистрироваться заранее?", a: "Нет, достаточно прийти и отсканировать QR-код на входе." },
            { q: "Есть ли парковка?", a: "Да, бесплатная парковка у главного корпуса университета." },
            { q: "Будет ли запись докладов?", a: "Да, записи появятся на этой странице через несколько дней после митапа." },
          ] },
          { id: "partners", type: "partners", title: "Партнёры", items: [{ name: "Narxoz University" }, { name: "Kaspi Lab" }, { name: "Beeline Kazakhstan" }, { name: "Astana Hub" }] },
          { id: "materials", type: "materials" },
          { id: "participants", type: "participants" },
        ],
      },
    };
  }
  return { name, config: { ...DEFAULT_CONFIG } };
}
function demoSave(slug: string, rec: DemoEventRec) {
  try {
    localStorage.setItem(demoKey(slug), JSON.stringify(rec));
  } catch {}
}
function demoEvent(slug: string): EventInfo {
  const r = demoLoad(slug);
  return { id: "demo-event", slug, name: r.name, participants_count: demoProfiles.length + 1, config: r.config };
}
function slugify(name: string): string {
  const s = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return s || `event-${Math.random().toString(36).slice(2, 7)}`;
}
function demoCheckAdmin(slug: string, token: string | null) {
  void slug;
  if (!token) throw new ApiError(401, "Нужен токен организатора");
  if (token !== DEMO_ADMIN_TOKEN) throw new ApiError(403, "Неверный токен организатора");
}

// ---- публичные функции ----
export async function getEvent(slug: string): Promise<EventInfo> {
  if (DEMO) { await delay(); demo.slug = slug; return demoEvent(slug); }
  const ev = await request<EventInfo>(`/events/${encodeURIComponent(slug)}`);
  return { ...ev, config: withDefaults(ev.config) };
}

export async function joinEvent(slug: string, body: JoinRequest): Promise<JoinResponse> {
  if (DEMO) {
    await delay();
    demo.slug = slug;
    const participant: PublicProfile = { id: "me", name: body.name, role: body.role, offer: body.offer, seek: body.seek, interests: body.interests, goal: body.goal, goal_text: body.goal === "other" ? (body.goal_text ?? "").trim() || null : null, answers: body.answers ?? {}, level: body.level ?? null, skills: body.skills ?? [], languages: body.languages ?? [], work_format: body.work_format ?? null, bio: body.bio ?? null, avatar_url: demoMe()?.participant.avatar_url ?? null };
    try { localStorage.setItem("smartmeet:demo:me", JSON.stringify({ participant, contacts: body.contacts })); } catch {}
    setCardCode(slug, DEMO_SELF_CODE);
    return { participant, contacts: body.contacts, token: "demo-token", card_code: DEMO_SELF_CODE };
  }
  const res = await request<JoinResponse>(`/events/${encodeURIComponent(slug)}/participants`, { method: "POST", body });
  if (res.card_code) setCardCode(slug, res.card_code);
  return res;
}

export async function getRecommendations(token: string, limit = 5): Promise<Recommendation[]> {
  if (DEMO) {
    await delay();
    const w = applyScenario(demoLoad(demo.slug).config).weights;
    return sampleRecommendations(w, "me", 8)
      .filter((r) => !demo.liked.has(r.participant.id) && !demo.skipped.has(r.participant.id))
      .slice(0, limit);
  }
  return request<Recommendation[]>(`/recommendations?limit=${limit}`, { token });
}

export async function sendLike(token: string, targetId: string, action: "like" | "skip"): Promise<LikeResponse> {
  if (DEMO) {
    await delay();
    if (action === "skip") { demo.skipped.add(targetId); return { matched: false }; }
    demo.liked.add(targetId);
    const idx = demoProfiles.findIndex((p) => p.id === targetId);
    if (idx >= 0 && idx < demoContacts.length) {
      const match = { participant: demoProfiles[idx], contacts: demoContacts[idx] };
      demo.matches.unshift(match);
      return { matched: true, match };
    }
    return { matched: false };
  }
  return request<LikeResponse>("/likes", { method: "POST", body: { target_id: targetId, action }, token });
}

export async function getMatches(token: string): Promise<Match[]> {
  if (DEMO) {
    await delay();
    if (demo.matches.length === 0) {
      return demoProfiles.slice(0, 2).map((p, i) => ({ participant: p, contacts: demoContacts[i] }));
    }
    return demo.matches;
  }
  return request<Match[]>("/matches", { token });
}

// ---- организатор ----
export async function createEvent(name: string, slug?: string, platformKey?: string): Promise<EventInfo & { admin_token: string }> {
  if (DEMO) {
    await delay(400);
    const s = slug || slugify(name);
    if (s === "taken") throw new ApiError(409, "Такой адрес уже занят");
    const config = { ...DEFAULT_CONFIG };
    demoSave(s, { name, config });
    return { id: "demo-event", slug: s, name, participants_count: 0, config, admin_token: DEMO_ADMIN_TOKEN };
  }
  const ev = await request<EventInfo & { admin_token: string }>("/events", { method: "POST", body: { name, ...(slug ? { slug } : {}) }, platformKey });
  return { ...ev, config: withDefaults(ev.config) };
}

export async function getAdmin(slug: string): Promise<AdminData> {
  const adminToken = getAdminToken(slug);
  if (DEMO) {
    await delay();
    demoCheckAdmin(slug, adminToken);
    const event = demoEvent(slug);
    return {
      event,
      stats: { participants: demoProfiles.length + 1, likes: 21, matches: 4 },
      participants: [demoViewer, ...demoProfiles].map((p) => ({ id: p.id, name: p.name, role: p.role })),
    };
  }
  const d = await request<AdminData>(`/events/${encodeURIComponent(slug)}/admin`, { adminToken });
  return { ...d, event: { ...d.event, config: withDefaults(d.event.config) } };
}

export async function updateEvent(slug: string, body: { name?: string; config: EventConfig }): Promise<EventInfo> {
  const adminToken = getAdminToken(slug);
  if (DEMO) {
    await delay(450);
    demoCheckAdmin(slug, adminToken);
    const cur = demoLoad(slug);
    const next = { name: body.name?.trim() || cur.name, config: applyScenario(body.config) };
    demoSave(slug, next);
    return demoEvent(slug);
  }
  const ev = await request<EventInfo>(`/events/${encodeURIComponent(slug)}`, { method: "PUT", body, adminToken });
  return { ...ev, config: withDefaults(ev.config) };
}

export async function previewRecs(
  slug: string,
  body: { config: EventConfig; participant_id?: string | null; limit?: number },
): Promise<PreviewResponse> {
  const adminToken = getAdminToken(slug);
  const payload = { config: { ...body.config, hub_blocks: null, hub_style: null }, limit: body.limit ?? 5, ...(body.participant_id ? { participant_id: body.participant_id } : {}) };
  if (DEMO) {
    await delay(300);
    demoCheckAdmin(slug, adminToken);
    const viewer = [demoViewer, ...demoProfiles].find((p) => p.id === body.participant_id) ?? demoViewer;
    const w = body.config.scenario === "custom" ? normalizeWeights(body.config.weights) : PRESETS[body.config.scenario].weights;
    return { viewer, recommendations: sampleRecommendations(w, viewer.id, payload.limit) };
  }
  return request<PreviewResponse>(`/events/${encodeURIComponent(slug)}/preview`, { method: "POST", body: payload, adminToken });
}

// ---- карта (SmartPass) ----
function demoMaterialsKey(slug: string) { return `smartmeet:demo:materials:${slug}`; }
function demoMaterials(slug: string): Material[] {
  try {
    const raw = localStorage.getItem(demoMaterialsKey(slug));
    if (raw) return JSON.parse(raw) as Material[];
  } catch {}
  const now = new Date().toISOString();
  return [
    { id: "m1", kind: "photo", title: "Фотоальбом события", url: "https://example.com/album", created_at: now },
    { id: "m2", kind: "video", title: "Запись главной сцены", url: "https://example.com/video", created_at: now },
    { id: "m3", kind: "slides", title: "Презентации спикеров", url: "https://example.com/slides", created_at: now },
    { id: "m4", kind: "link", title: "Чат участников в Telegram", url: "https://t.me/example", created_at: now },
  ];
}
function demoSaveMaterials(slug: string, list: Material[]) {
  try { localStorage.setItem(demoMaterialsKey(slug), JSON.stringify(list)); } catch {}
}

function demoSelf(): { participant: PublicProfile; contacts: Contacts } {
  try {
    const raw = localStorage.getItem("smartmeet:demo:me");
    if (raw) return JSON.parse(raw);
  } catch {}
  return { participant: demoViewer, contacts: { telegram: "@damir_dev", github: "damir-dev", email: "damir@example.com" } };
}

async function demoCard(code: string, hasToken: boolean): Promise<CardOut> {
  await delay(350);
  const up = code.toUpperCase();
  const slug = "demo";
  const event = demoEvent(slug);
  const finished = event.config.phase === "finished";
  const materials = finished ? demoMaterials(slug) : [];
  if (up === DEMO_SELF_CODE) {
    const me = demoSelf();
    const matches = demo.matches.length ? demo.matches : demoProfiles.slice(0, 2).map((p, i) => ({ participant: p, contacts: demoContacts[i] }));
    return { code: up, participant: me.participant, event, relation: hasToken ? "self" : "anonymous", contacts: hasToken ? me.contacts : null, materials, matches: hasToken ? matches : [] };
  }
  const idx = up === DEMO_CARD_CODE ? 0 : demoProfiles.findIndex((_, i) => `DEMO${2025 + i}` === up);
  if (idx < 0) throw new ApiError(404, "Карта не найдена");
  const p = demoProfiles[idx];
  let relation: Relation = "anonymous";
  if (hasToken) {
    relation = demo.matches.some((m) => m.participant.id === p.id) ? "matched" : demo.liked.has(p.id) ? "liked" : "none";
  }
  return { code: up, participant: p, event, relation, contacts: relation === "matched" ? (demoContacts[idx] ?? {}) : null, materials, matches: [] };
}

/** Публичная страница карты. Токен участника берём из localStorage события карты. */
export async function getCard(code: string): Promise<CardOut> {
  const c = encodeURIComponent(code);
  if (DEMO) {
    return demoCard(code, !!getToken("demo"));
  }
  // если уже знаем, к какому событию относится код — сразу отправляем токен
  let knownSlug: string | null = null;
  try { knownSlug = localStorage.getItem(cardSlugKey(code)); } catch {}
  const first = await request<CardOut>(`/cards/${c}`, { token: knownSlug ? getToken(knownSlug) : null });
  let card = first;
  if (first.relation === "anonymous") {
    const t = getToken(first.event.slug);
    if (t && !(knownSlug === first.event.slug)) card = await request<CardOut>(`/cards/${c}`, { token: t });
  }
  try { localStorage.setItem(cardSlugKey(code), card.event.slug); } catch {}
  return { ...card, materials: card.materials ?? [], matches: card.matches ?? [], event: { ...card.event, config: withDefaults(card.event.config) } };
}

function demoMe(): { participant: PublicProfile; contacts: Contacts } | null {
  try {
    const raw = localStorage.getItem("smartmeet:demo:me");
    return raw ? (JSON.parse(raw) as { participant: PublicProfile; contacts: Contacts }) : null;
  } catch {
    return null;
  }
}

/** Профиль текущего участника (для Telegram-подключения); в демо ссылки на бота нет. */
export async function getMe(token: string): Promise<MeResponse | null> {
  if (DEMO) return null;
  try {
    return await request<MeResponse>("/me", { token });
  } catch {
    return null;
  }
}

/** Профиль для формы редактирования; в отличие от getMe бросает ошибку (в т.ч. 401). */
export async function getMyProfile(slug: string, token: string): Promise<MeResponse> {
  if (DEMO) {
    await delay();
    const me = demoMe();
    if (!me) throw new ApiError(401, "Нет анкеты");
    return { ...me, event: demoEvent(slug), card_code: DEMO_SELF_CODE };
  }
  return request<MeResponse>("/me", { token });
}

/** Сохранить правки анкеты (PUT /me): те же поля и валидация, что при регистрации. */
export async function updateMe(token: string, body: JoinRequest): Promise<MeResponse> {
  if (DEMO) {
    await delay();
    const old = demoMe();
    const participant: PublicProfile = { id: old?.participant.id ?? "me", name: body.name, role: body.role, offer: body.offer, seek: body.seek, interests: body.interests, goal: body.goal, goal_text: body.goal === "other" ? (body.goal_text ?? "").trim() || null : null, answers: body.answers ?? {}, level: body.level ?? null, skills: body.skills ?? [], languages: body.languages ?? [], work_format: body.work_format ?? null, bio: body.bio ?? null, avatar_url: demoMe()?.participant.avatar_url ?? null };
    try { localStorage.setItem("smartmeet:demo:me", JSON.stringify({ participant, contacts: body.contacts })); } catch {}
    return { participant, contacts: body.contacts, event: demoEvent(demo.slug), card_code: DEMO_SELF_CODE };
  }
  return request<MeResponse>("/me", { method: "PUT", body, token });
}

/** Загрузить аватарку (data URL jpeg/png/webp ≤ 600 КБ). Возвращает относительный URL с версией. */
export async function putAvatar(token: string, dataUrl: string): Promise<string | null> {
  if (DEMO) {
    const me = demoMe();
    if (me) try { localStorage.setItem("smartmeet:demo:me", JSON.stringify({ ...me, participant: { ...me.participant, avatar_url: dataUrl } })); } catch {}
    return dataUrl;
  }
  const r = await request<{ avatar_url: string | null }>("/me/avatar", { method: "PUT", body: { data_url: dataUrl }, token });
  return r.avatar_url;
}

export async function deleteAvatar(token: string): Promise<void> {
  if (DEMO) {
    const me = demoMe();
    if (me) try { localStorage.setItem("smartmeet:demo:me", JSON.stringify({ ...me, participant: { ...me.participant, avatar_url: null } })); } catch {}
    return;
  }
  await request<{ avatar_url: string | null }>("/me/avatar", { method: "DELETE", token });
}

/** Код карты текущего участника: из localStorage или через /me. */
export async function getMyCardCode(slug: string, token: string): Promise<string | null> {
  const stored = getCardCode(slug);
  if (stored) return stored;
  if (DEMO) return DEMO_SELF_CODE;
  try {
    const me = await request<MeResponse>("/me", { token });
    if (me.card_code) {
      setCardCode(slug, me.card_code);
      return me.card_code;
    }
  } catch {}
  return null;
}

export async function listMaterials(slug: string): Promise<Material[]> {
  const adminToken = getAdminToken(slug);
  if (DEMO) { await delay(200); demoCheckAdmin(slug, adminToken); return demoMaterials(slug); }
  return request<Material[]>(`/events/${encodeURIComponent(slug)}/materials`, { adminToken });
}

export async function addMaterial(slug: string, body: { kind: MaterialKind; title: string; url: string }): Promise<Material> {
  const adminToken = getAdminToken(slug);
  if (DEMO) {
    await delay(250);
    demoCheckAdmin(slug, adminToken);
    const list = demoMaterials(slug);
    if (list.length >= 50) throw new ApiError(422, "Не более 50 материалов на событие");
    const m: Material = { id: `m${Date.now()}`, ...body, created_at: new Date().toISOString() };
    demoSaveMaterials(slug, [m, ...list]);
    return m;
  }
  return request<Material>(`/events/${encodeURIComponent(slug)}/materials`, { method: "POST", body, adminToken });
}

export async function deleteMaterial(slug: string, id: string): Promise<void> {
  const adminToken = getAdminToken(slug);
  if (DEMO) {
    await delay(200);
    demoCheckAdmin(slug, adminToken);
    demoSaveMaterials(slug, demoMaterials(slug).filter((m) => m.id !== id));
    return;
  }
  await request<void>(`/events/${encodeURIComponent(slug)}/materials/${encodeURIComponent(id)}`, { method: "DELETE", adminToken });
}

export async function listCards(slug: string): Promise<CardRow[]> {
  const adminToken = getAdminToken(slug);
  if (DEMO) {
    await delay(250);
    demoCheckAdmin(slug, adminToken);
    return [demoViewer, ...demoProfiles].map((p, i) => ({
      participant_id: p.id, name: p.name, role: p.role,
      card_code: i === 0 ? DEMO_SELF_CODE : i === 1 ? DEMO_CARD_CODE : `DEMO${2025 + i - 1}`,
    }));
  }
  return request<CardRow[]>(`/events/${encodeURIComponent(slug)}/cards`, { adminToken });
}

export async function deleteParticipant(slug: string, id: string): Promise<void> {
  const adminToken = getAdminToken(slug);
  if (DEMO) {
    await delay(200);
    demoCheckAdmin(slug, adminToken);
    return;
  }
  await request<void>(`/events/${encodeURIComponent(slug)}/participants/${encodeURIComponent(id)}`, { method: "DELETE", adminToken });
}

// ---- страница события (хаб) ----
/** Адрес картинки галереи: data:/https — как есть, относительный путь — с базой API. */
export function photoSrc(url: string): string {
  return /^(data:|https?:)/.test(url) ? url : `${API_URL}${url}`;
}

// ---- галерея (фото хранятся на сервере, в демо — в localStorage) ----
export const MAX_PHOTOS = 12;
function demoPhotosKey(slug: string) { return `smartmeet:demo:photos:${slug}`; }
function demoPhotos(slug: string): Photo[] {
  try {
    const raw = localStorage.getItem(demoPhotosKey(slug));
    if (raw) return JSON.parse(raw) as Photo[];
  } catch {}
  return [];
}
function demoSavePhotos(slug: string, list: Photo[]) {
  try { localStorage.setItem(demoPhotosKey(slug), JSON.stringify(list)); } catch { throw new ApiError(507, "Не хватило места в браузере для демо-фото"); }
}

export async function listPhotos(slug: string): Promise<Photo[]> {
  if (DEMO) { await delay(150); return demoPhotos(slug); }
  return request<Photo[]>(`/events/${encodeURIComponent(slug)}/photos`);
}

export async function uploadPhoto(slug: string, body: { data_url: string; caption?: string | null; width?: number; height?: number }): Promise<Photo> {
  const adminToken = getAdminToken(slug);
  if (DEMO) {
    await delay(250);
    demoCheckAdmin(slug, adminToken);
    const list = demoPhotos(slug);
    if (list.length >= MAX_PHOTOS) throw new ApiError(409, `Не более ${MAX_PHOTOS} фото`);
    const ph: Photo = { id: `p${Date.now()}${Math.random().toString(36).slice(2, 5)}`, url: body.data_url, caption: body.caption || null, width: body.width ?? null, height: body.height ?? null };
    demoSavePhotos(slug, [...list, ph]);
    return ph;
  }
  return request<Photo>(`/events/${encodeURIComponent(slug)}/photos`, { method: "POST", body: { data_url: body.data_url, caption: body.caption || null }, adminToken });
}

export async function patchPhoto(slug: string, id: string, body: { caption?: string | null; position?: number }): Promise<Photo> {
  const adminToken = getAdminToken(slug);
  if (DEMO) {
    await delay(120);
    demoCheckAdmin(slug, adminToken);
    let list = demoPhotos(slug);
    const cur = list.find((p) => p.id === id);
    if (!cur) throw new ApiError(404, "Фото не найдено");
    if ("caption" in body) cur.caption = body.caption || null;
    if (body.position !== undefined) {
      list = list.filter((p) => p.id !== id);
      list.splice(Math.min(body.position, list.length), 0, cur);
    }
    demoSavePhotos(slug, list);
    return cur;
  }
  return request<Photo>(`/events/${encodeURIComponent(slug)}/photos/${encodeURIComponent(id)}`, { method: "PATCH", body, adminToken });
}

export async function deletePhoto(slug: string, id: string): Promise<void> {
  const adminToken = getAdminToken(slug);
  if (DEMO) {
    await delay(150);
    demoCheckAdmin(slug, adminToken);
    demoSavePhotos(slug, demoPhotos(slug).filter((p) => p.id !== id));
    return;
  }
  await request<void>(`/events/${encodeURIComponent(slug)}/photos/${encodeURIComponent(id)}`, { method: "DELETE", adminToken });
}

export async function getHub(slug: string): Promise<HubData> {
  if (DEMO) {
    await delay(300);
    const event = demoEvent(slug);
    const cfg = event.config;
    const people: HubParticipant[] = [demoViewer, ...demoProfiles].map((p, i) => ({
      name: p.name, role: p.role, interests: p.interests,
      card_code: i === 0 ? DEMO_SELF_CODE : i === 1 ? DEMO_CARD_CODE : `DEMO${2025 + i - 1}`,
    }));
    const now = new Date().toISOString();
    const photos: Material[] = [
      { id: "hp1", kind: "photo", title: "Карта участника", url: "/demo/photo-card.png", created_at: now },
      { id: "hp2", kind: "photo", title: "Лента знакомств", url: "/demo/photo-feed.png", created_at: now },
    ];
    return {
      event,
      participants_count: event.participants_count,
      participants: cfg.modules.public_participants ? people : null,
      materials: cfg.modules.materials ? [...photos, ...demoMaterials(slug).filter((m) => m.kind !== "photo")] : [],
      photos: demoPhotos(slug),
    };
  }
  const h = await request<HubData>(`/events/${encodeURIComponent(slug)}/hub`);
  return { ...h, materials: h.materials ?? [], photos: h.photos ?? [], event: { ...h.event, config: withDefaults(h.event.config) } };
}

// ---- карта мероприятия и активность ----
export interface MapZone { id: string; name: string; emoji?: string | null; x: number; y: number; color?: string | null }
export interface MapNode { id: string; name: string; role: string; avatar_url: string | null; zone_id: string | null; card_code: string }
export interface MapEdge { a: string; b: string }
export interface MapData {
  enabled: boolean;
  plan_url: string | null;
  zones: MapZone[];
  show_matches: boolean;
  /** полупрозрачная надпись в центре карты */
  watermark?: string | null;
  nodes: MapNode[];
  edges: MapEdge[];
  counts: Record<string, number>;
  total: number;
  updated_at: string;
}
export interface MapState { zone_id: string | null; visible: boolean }
export interface ActivityRow { label: string; value: string; points: number; max_points: number }
export interface Activity { score: number; rank: number; total: number; breakdown: ActivityRow[] }
export interface TopRow { name: string; score: number }

const DEMO_ZONES: MapZone[] = [
  { id: "main", name: "Главный зал", emoji: "🎤", x: 28, y: 34, color: "#2f8cff" },
  { id: "expo", name: "Экспо", emoji: "🧪", x: 72, y: 30, color: "#ff5ccf" },
  { id: "lounge", name: "Лаунж", emoji: "☕", x: 50, y: 74, color: "#1fd1a5" },
];
function demoMapKey(slug: string) { return `smartmeet:demo:map:${slug}`; }
function demoMapState(slug: string): MapState {
  try { const raw = localStorage.getItem(demoMapKey(slug)); if (raw) return JSON.parse(raw) as MapState; } catch {}
  return { zone_id: null, visible: true };
}
function demoMapSave(slug: string, st: MapState) { try { localStorage.setItem(demoMapKey(slug), JSON.stringify(st)); } catch {} }

/** Публичная карта события (без контактов); автообновляется опросом. */
export async function getMap(slug: string): Promise<MapData> {
  if (DEMO) {
    const st = demoMapState(slug);
    const all = [demoViewer, ...demoProfiles];
    const zoneOf = (i: number) => (i === 0 ? st.zone_id : i % 4 === 3 ? null : DEMO_ZONES[i % 3].id);
    const nodes: MapNode[] = all.map((p, i) => ({ id: p.id, name: p.name, role: p.role, avatar_url: null, zone_id: zoneOf(i), card_code: i === 0 ? DEMO_SELF_CODE : `DEMO${2024 + i}` }))
      .filter((n, i) => i !== 0 || st.visible);
    const counts: Record<string, number> = Object.fromEntries(DEMO_ZONES.map((z) => [z.id, 0]));
    nodes.forEach((n) => { if (n.zone_id) counts[n.zone_id]++; });
    return { enabled: true, plan_url: null, zones: DEMO_ZONES, show_matches: true, nodes, edges: [{ a: "d1", b: "d2" }, { a: "d3", b: "d8" }, { a: "d4", b: "d6" }, { a: "d0", b: "d1" }].filter((e) => nodes.some((n) => n.id === e.a) && nodes.some((n) => n.id === e.b)), counts, total: nodes.length, updated_at: new Date().toISOString() };
  }
  return request<MapData>(`/events/${encodeURIComponent(slug)}/map`);
}

/** Адрес плана: относительный путь с базой API. */
export function mapPlanSrc(url: string): string {
  return /^(data:|https?:)/.test(url) ? url : `${API_URL}${url}`;
}

/** Адрес аватарки узла карты: относительный путь с базой API. */
export function avatarSrc(url: string): string {
  return /^(data:|https?:)/.test(url) ? url : `${API_URL}${url}`;
}

export async function putMap(slug: string, body: { zones?: MapZone[]; show_matches?: boolean; enabled?: boolean; watermark?: string }): Promise<MapData> {
  const adminToken = getAdminToken(slug);
  if (DEMO) { await delay(150); demoCheckAdmin(slug, adminToken); return getMap(slug); }
  return request<MapData>(`/events/${encodeURIComponent(slug)}/map`, { method: "PUT", body, adminToken });
}

export async function putMapPlan(slug: string, data_url: string): Promise<MapData> {
  const adminToken = getAdminToken(slug);
  if (DEMO) { await delay(150); demoCheckAdmin(slug, adminToken); throw new ApiError(501, "В демо-режиме план не загружается"); }
  return request<MapData>(`/events/${encodeURIComponent(slug)}/map/plan`, { method: "PUT", body: { data_url }, adminToken });
}

export async function deleteMapPlan(slug: string): Promise<void> {
  const adminToken = getAdminToken(slug);
  if (DEMO) { await delay(100); demoCheckAdmin(slug, adminToken); return; }
  await request<void>(`/events/${encodeURIComponent(slug)}/map/plan`, { method: "DELETE", adminToken });
}

export async function getMapState(token: string, slug?: string): Promise<MapState> {
  if (DEMO) return demoMapState(slug ?? "");
  return request<MapState>("/me/map-state", { token });
}

/** Отметка «Я здесь»; zoneId = null — «Ушёл». */
export async function checkin(token: string, zoneId: string | null, slug?: string): Promise<MapState> {
  if (DEMO) { const st = { ...demoMapState(slug ?? ""), zone_id: zoneId }; demoMapSave(slug ?? "", st); return st; }
  return request<MapState>("/me/checkin", { method: "POST", body: { zone_id: zoneId }, token });
}

export async function setMapVisibility(token: string, visible: boolean, slug?: string): Promise<MapState> {
  if (DEMO) { const st = { ...demoMapState(slug ?? ""), visible }; demoMapSave(slug ?? "", st); return st; }
  return request<MapState>("/me/map-visibility", { method: "POST", body: { visible }, token });
}

/** Deep-link на бота для входа: https://t.me/{bot}?start=login_{slug}. null, если бот не настроен или slug не подходит для параметра start. */
export function telegramLoginUrl(bot: string | null | undefined, slug: string): string | null {
  const param = `login_${slug}`;
  if (!bot || param.length > 64 || !/^[A-Za-z0-9_-]+$/.test(param)) return null;
  return `https://t.me/${bot}?start=${param}`;
}

/** Обмен одноразового кода из бота на новый токен участника. */
export async function loginWithTelegram(slug: string, code: string): Promise<TelegramLoginResponse> {
  if (DEMO) {
    await delay();
    return { token: "demo-token", participant_id: "me", slug, name: demoMe()?.participant.name ?? "Гость" };
  }
  return request<TelegramLoginResponse>(`/events/${encodeURIComponent(slug)}/login/telegram`, { method: "POST", body: { code } });
}

export async function disconnectTelegram(token: string): Promise<void> {
  if (DEMO) return;
  await request<void>("/me/telegram/disconnect", { method: "POST", token });
}

export async function getActivity(token: string): Promise<Activity> {
  if (DEMO) {
    return { score: 62, rank: 3, total: 9, breakdown: [
      { label: "Заполненность анкеты", value: "5 из 8", points: 19, max_points: 30 },
      { label: "Лайки", value: "6", points: 12, max_points: 20 },
      { label: "Взаимные мэтчи", value: "2", points: 16, max_points: 25 },
      { label: "Отметки «Я здесь»", value: "1", points: 5, max_points: 15 },
      { label: "Telegram подключён", value: "нет", points: 0, max_points: 10 },
    ] };
  }
  return request<Activity>("/me/activity", { token });
}

export async function getActivityTop(slug: string): Promise<TopRow[]> {
  const adminToken = getAdminToken(slug);
  if (DEMO) { await delay(100); demoCheckAdmin(slug, adminToken); return [{ name: "Алия", score: 88 }, { name: "Арман", score: 74 }, { name: "Ева", score: 61 }]; }
  return request<TopRow[]>(`/events/${encodeURIComponent(slug)}/activity/top`, { adminToken });
}
