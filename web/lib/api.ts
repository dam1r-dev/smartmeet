// Типы и клиент API SmartMeet (контракт: docs/API.md)

export type Goal =
  | "team"
  | "job"
  | "hire"
  | "cofounder"
  | "mentor"
  | "mentee"
  | "partners"
  | "networking";

export const GOAL_LABELS: Record<Goal, string> = {
  team: "Ищу команду или людей в команду",
  job: "Ищу работу или стажировку",
  hire: "Нанимаю",
  cofounder: "Ищу кофаундера",
  mentor: "Хочу быть ментором",
  mentee: "Ищу ментора",
  partners: "Ищу партнёров или клиентов",
  networking: "Просто знакомлюсь",
};

export interface EventInfo {
  id: string;
  slug: string;
  name: string;
  participants_count: number;
}

export interface PublicProfile {
  id: string;
  name: string;
  role: string;
  offer: string;
  seek: string;
  interests: string[];
  goal: Goal;
}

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
  contacts: Contacts;
}

export interface JoinResponse {
  participant: PublicProfile;
  contacts: Contacts;
  token: string;
}

export interface Recommendation {
  participant: PublicProfile;
  score: number;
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
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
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

// ---- fetch-обёртка ----
async function request<T>(path: string, opts: { method?: string; body?: unknown; token?: string | null } = {}): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.token) headers["X-Participant-Token"] = opts.token;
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
    try {
      const data = await res.json();
      if (typeof data?.detail === "string") detail = data.detail;
      else if (Array.isArray(data?.detail)) detail = "Проверьте заполнение полей";
    } catch {}
    throw new ApiError(res.status, detail || `Ошибка сервера (${res.status})`);
  }
  return (await res.json()) as T;
}

// ---- демо-данные ----
const demoProfiles: PublicProfile[] = [
  { id: "d1", name: "Алия", role: "Data Scientist", offer: "ML-модели, анализ данных, прототипы на Python", seek: "Фронтенд-разработчика в команду на хакатон", interests: ["ML", "EdTech", "NLP"], goal: "team" },
  { id: "d2", name: "Арман", role: "Product Manager", offer: "Кастдевы, валидация идей, выход на первых клиентов", seek: "Технического кофаундера для B2B SaaS", interests: ["SaaS", "Fintech", "B2B"], goal: "cofounder" },
  { id: "d3", name: "Мадина", role: "UX/UI дизайнер", offer: "Дизайн интерфейсов, исследования, дизайн-системы", seek: "Команду с сильным продуктовым треком", interests: ["Дизайн", "Mobile", "AI"], goal: "team" },
  { id: "d4", name: "Тимур", role: "Backend-разработчик", offer: "Python, FastAPI, PostgreSQL, деплой в облако", seek: "Ментора по архитектуре высоконагруженных систем", interests: ["Backend", "DevOps", "Cloud"], goal: "mentee" },
  { id: "d5", name: "Дана", role: "HR / Tech Recruiter", offer: "Вакансии и стажировки в IT-компаниях Алматы", seek: "Джунов и мидлов с реальными проектами", interests: ["Hiring", "Карьера"], goal: "hire" },
];
const demoRecs: Recommendation[] = [
  { participant: demoProfiles[0], score: 0.91, reason: "Вы ищете ML-инженера в команду, а Алия ищет фронтенд-разработчика — ваши навыки закрывают потребности друг друга.", icebreaker: "Привет! Ты ещё ищешь фронтенд в команду на хакатон?" },
  { participant: demoProfiles[1], score: 0.84, reason: "Арман валидирует B2B-идею и ищет технического партнёра, а вы умеете быстро собирать интерфейсы на Next.js.", icebreaker: "Привет! Расскажи про свою B2B-идею — какую боль решаете?" },
  { participant: demoProfiles[2], score: 0.78, reason: "Мадина делает дизайн-системы, а вам нужен дизайн для командного проекта. Общий интерес — AI-продукты.", icebreaker: "Привет! Покажешь свои работы по дизайн-системам?" },
  { participant: demoProfiles[3], score: 0.7, reason: "Тимур пишет бэкенд на FastAPI, а в вашей команде как раз не хватает серверной части.", icebreaker: "Привет! Ты уже определился с командой на хакатон?" },
  { participant: demoProfiles[4], score: 0.62, reason: "Дана ищет разработчиков с реальными проектами — у вас есть опыт, который можно показать.", icebreaker: "Привет! Какие стажировки сейчас открыты у вас?" },
];
const demoContacts: Contacts[] = [
  { telegram: "@aliya_ds", github: "aliya-ds", email: "aliya@example.com" },
  { telegram: "@arman_pm", linkedin: "https://linkedin.com/in/arman-pm" },
];

interface DemoState { liked: Set<string>; skipped: Set<string>; matches: Match[] }
const demo: DemoState = { liked: new Set(), skipped: new Set(), matches: [] };
const delay = () => new Promise((r) => setTimeout(r, 250));

function demoEvent(slug: string): EventInfo {
  return { id: "demo-event", slug, name: slug === "demo" ? "KazIT Meetup #5" : `Событие ${slug}`, participants_count: 87 };
}

// ---- публичные функции ----
export async function getEvent(slug: string): Promise<EventInfo> {
  if (DEMO) { await delay(); return demoEvent(slug); }
  return request<EventInfo>(`/events/${encodeURIComponent(slug)}`);
}

export async function joinEvent(slug: string, body: JoinRequest): Promise<JoinResponse> {
  if (DEMO) {
    await delay();
    return {
      participant: { id: "me", name: body.name, role: body.role, offer: body.offer, seek: body.seek, interests: body.interests, goal: body.goal },
      contacts: body.contacts,
      token: "demo-token",
    };
  }
  return request<JoinResponse>(`/events/${encodeURIComponent(slug)}/participants`, { method: "POST", body });
}

export async function getRecommendations(token: string, limit = 5): Promise<Recommendation[]> {
  if (DEMO) {
    await delay();
    return demoRecs.filter((r) => !demo.liked.has(r.participant.id) && !demo.skipped.has(r.participant.id)).slice(0, limit);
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
