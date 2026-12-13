// Конфиг события: значения по умолчанию, пресеты, валидация (зеркалит docs/ORGANIZER.md)
import { normalizeBlocks, normalizeStyle, validateHub } from "./hub";
import type { CardDesign, CardFont, CardLayout, CardMaterial, EventConfig, FormField, Goal, Modules, Scenario, Theme, Weights } from "./api";

export const ALL_GOALS: Goal[] = ["team", "job", "hire", "cofounder", "investor_seek", "investor", "mentor", "mentee", "partners", "networking", "other"];

export const GOAL_SHORT: Record<Goal, string> = {
  team: "Команда",
  job: "Работа",
  hire: "Найм",
  cofounder: "Кофаундер",
  investor_seek: "Ищет инвестора",
  investor: "Инвестор",
  mentor: "Ментор",
  mentee: "Ищу ментора",
  partners: "Партнёры",
  networking: "Нетворкинг",
  other: "Другое",
};

/** Подпись цели участника: для «Другое» — его собственный текст. */
export function goalShort(p: { goal: Goal; goal_text?: string | null }): string {
  if (p.goal === "other" && p.goal_text?.trim()) return p.goal_text.trim();
  return GOAL_SHORT[p.goal] ?? p.goal;
}

export const ACCENT_SWATCHES = ["#2f8cff", "#8b5cff", "#1fd1a5", "#ff5ccf", "#ffb020", "#ff4d4f"];

export type PresetScenario = Exclude<Scenario, "custom">;

export const PRESETS: Record<PresetScenario, { title: string; hint: string; weights: Weights; goals: Goal[] }> = {
  hackathon: {
    title: "Хакатон",
    hint: "Собрать команды",
    weights: { mutual: 0.5, interest: 0.15, goal: 0.35 },
    goals: ["team", "mentor", "mentee", "networking"],
  },
  jobfair: {
    title: "Ярмарка вакансий",
    hint: "Соискатель ↔ работодатель",
    weights: { mutual: 0.45, interest: 0.1, goal: 0.45 },
    goals: ["job", "hire", "networking"],
  },
  conference: {
    title: "Конференция",
    hint: "Нетворкинг",
    weights: { mutual: 0.55, interest: 0.2, goal: 0.25 },
    goals: [...ALL_GOALS],
  },
};

export const DEFAULT_MODULES: Modules = { badge: true, materials: true, telegram: false, sponsor_report: false, github: false, public_participants: true };

export const DEFAULT_CERTIFICATE = { enabled: true, title: "Сертификат участника", signer: "Оргкомитет" };

export const CARD_MATERIALS: CardMaterial[] = ["metal", "matte", "glossy", "holo", "glass", "carbon"];
export const CARD_FONTS: CardFont[] = ["unbounded", "rubik", "inter", "mono", "serif"];
export const CARD_LAYOUTS: CardLayout[] = ["classic", "centered", "minimal", "image"];
export const CARD_MATERIAL_LABEL: Record<CardMaterial, string> = {
  metal: "Металл", matte: "Матовая", glossy: "Глянец", holo: "Голограмма", glass: "Стекло", carbon: "Карбон",
};
export const CARD_MATERIAL_SWATCH: Record<CardMaterial, string> = {
  metal: "linear-gradient(135deg,#e9edf5,#7f8aa0 45%,#d5dbe8 60%,#5b6579)",
  matte: "linear-gradient(135deg,#3a4764,#222c44)",
  glossy: "linear-gradient(135deg,#7fb2ff,#1b2f66 55%,#a9d0ff)",
  holo: "conic-gradient(from 200deg,#ff7ad9,#7a8cff,#4df0ff,#9dff8a,#ffe46b,#ff7ad9)",
  glass: "linear-gradient(135deg,rgba(255,255,255,.75),rgba(180,220,255,.25) 60%,rgba(255,255,255,.6))",
  carbon: "repeating-linear-gradient(45deg,#15161a 0 3px,#2c2e35 3px 6px)",
};
export const CARD_FONT_LABEL: Record<CardFont, string> = {
  unbounded: "Unbounded", rubik: "Rubik", inter: "Inter", mono: "JetBrains Mono", serif: "Playfair",
};
export const CARD_LAYOUT_LABEL: Record<CardLayout, string> = { classic: "Классика", centered: "По центру", minimal: "Минимал", image: "Своя картинка" };
export const CARD_IMAGE_MAX = 600000;

export const DEFAULT_CARD_DESIGN: CardDesign = {
  material: "metal",
  base: "#1b2a45",
  text_color: "#ffffff",
  image: null,
  image_opacity: 1,
  title: null,
  subtitle: null,
  font: "unbounded",
  layout: "classic",
};

const HEX = /^#[0-9a-fA-F]{6}$/;

export function cardDesignWithDefaults(c?: Partial<CardDesign> | null): CardDesign {
  const d = DEFAULT_CARD_DESIGN;
  const op = typeof c?.image_opacity === "number" && c.image_opacity >= 0 && c.image_opacity <= 1 ? c.image_opacity : d.image_opacity;
  return {
    material: c?.material && CARD_MATERIALS.includes(c.material) ? c.material : d.material,
    base: c?.base && HEX.test(c.base) ? c.base : d.base,
    text_color: c?.text_color && HEX.test(c.text_color) ? c.text_color : d.text_color,
    image: c?.image ?? null,
    image_opacity: op,
    title: c?.title ?? null,
    subtitle: c?.subtitle ?? null,
    font: c?.font && CARD_FONTS.includes(c.font) ? c.font : d.font,
    layout: c?.layout && CARD_LAYOUTS.includes(c.layout) ? c.layout : d.layout,
  };
}

export function validateCardDesign(c: CardDesign): string[] {
  const errs: string[] = [];
  if (!HEX.test(c.base)) errs.push("Карта: цвет тела в формате #RRGGBB");
  if (!HEX.test(c.text_color)) errs.push("Карта: цвет текста в формате #RRGGBB");
  if (c.image && (!/^data:image\/(png|jpeg|webp);base64,/.test(c.image) || c.image.length > CARD_IMAGE_MAX)) errs.push("Карта: фото слишком тяжёлое или неподдерживаемого формата");
  if (c.title !== null && (c.title.length < 1 || c.title.length > 40)) errs.push("Карта: заголовок от 1 до 40 символов");
  if (c.subtitle && c.subtitle.length > 60) errs.push("Карта: подзаголовок не более 60 символов");
  return errs;
}

export const DEFAULT_CONFIG: EventConfig = {
  card_design: { ...DEFAULT_CARD_DESIGN },
  phase: "live",
  certificate: { ...DEFAULT_CERTIFICATE },
  theme: "minimal",
  accent: "#2f8cff",
  logo: null,
  tagline: null,
  date_text: null,
  place: null,
  event_date: null,
  media_url: null,
  media_label: null,
  winners: [],
  program: [],
  scenario: "conference",
  weights: { ...PRESETS.conference.weights },
  goals: [...ALL_GOALS],
  fields: [],
  modules: { ...DEFAULT_MODULES },
  hub_blocks: null,
  hub_style: null,
};

export const THEMES: Theme[] = ["glass", "minimal", "badge"];

/** Добивает конфиг значениями по умолчанию (старый сервер мог не вернуть config). */
export function withDefaults(c?: Partial<EventConfig> | null): EventConfig {
  const d = DEFAULT_CONFIG;
  return {
    card_design: cardDesignWithDefaults(c?.card_design),
    phase: c?.phase === "finished" ? "finished" : "live",
    certificate: {
      enabled: c?.certificate?.enabled ?? DEFAULT_CERTIFICATE.enabled,
      title: c?.certificate?.title ?? DEFAULT_CERTIFICATE.title,
      signer: c?.certificate?.signer ?? DEFAULT_CERTIFICATE.signer,
    },
    theme: c?.theme && THEMES.includes(c.theme) ? c.theme : d.theme,
    accent: c?.accent && /^#[0-9a-fA-F]{6}$/.test(c.accent) ? c.accent : d.accent,
    logo: c?.logo ?? null,
    tagline: c?.tagline ?? null,
    date_text: c?.date_text ?? null,
    place: c?.place ?? null,
    event_date: c?.event_date ?? null,
    media_url: c?.media_url ?? null,
    media_label: c?.media_label ?? null,
    winners: (c?.winners ?? []).map((w) => ({ place: w.place, team: w.team ?? "", project: w.project ?? null, members: w.members ?? null, prize: w.prize ?? null })),
    program: (c?.program ?? []).map((i) => ({ time: i.time ?? "", title: i.title ?? "", speaker: i.speaker ?? null, note: i.note ?? null })),
    scenario: c?.scenario ?? d.scenario,
    weights: { ...d.weights, ...(c?.weights ?? {}) },
    goals: c?.goals && c.goals.length ? c.goals : [...d.goals],
    fields: c?.fields ?? [],
    modules: { ...d.modules, ...(c?.modules ?? {}) },
    hub_blocks: normalizeBlocks(c?.hub_blocks),
    hub_style: normalizeStyle(c?.hub_style),
  };
}

export function weightSum(w: Weights): number {
  return w.mutual + w.interest + w.goal;
}

export function normalizeWeights(w: Weights): Weights {
  const s = weightSum(w);
  if (s <= 0) return { ...PRESETS.conference.weights };
  return { mutual: w.mutual / s, interest: w.interest / s, goal: w.goal / s };
}

/** Как сервер: пресет перезаписывает веса, custom — нормирует. */
export function applyScenario(c: EventConfig): EventConfig {
  if (c.scenario !== "custom") return { ...c, weights: { ...PRESETS[c.scenario].weights } };
  return { ...c, weights: normalizeWeights(c.weights) };
}

export function validateConfig(c: EventConfig): string[] {
  const errs: string[] = [];
  if (!/^#[0-9a-fA-F]{6}$/.test(c.accent)) errs.push("Акцентный цвет должен быть в формате #RRGGBB");
  if (c.logo && c.logo.length > 300000) errs.push("Логотип слишком большой, загрузите файл поменьше");
  if (c.tagline && c.tagline.length > 140) errs.push("Подпись: не более 140 символов");
  if (c.date_text && c.date_text.length > 80) errs.push("Дата: не более 80 символов");
  if (c.place && c.place.length > 140) errs.push("Место: не более 140 символов");
  if (c.event_date && !/^\d{4}-\d{2}-\d{2}$/.test(c.event_date)) errs.push("Дата события в формате ГГГГ-ММ-ДД");
  if (c.media_url && (!/^https:\/\/\S+$/.test(c.media_url) || c.media_url.length > 500)) errs.push("Ссылка на диск: только https://, до 500 символов");
  if ((c.media_label ?? "").length > 60) errs.push("Текст кнопки диска: не более 60 символов");
  if (c.winners.length > 3) errs.push("Победителей не более 3");
  if (new Set(c.winners.map((w) => w.place)).size !== c.winners.length) errs.push("Победители: места не должны повторяться");
  c.winners.forEach((w, i) => {
    if (w.team.trim().length < 1 || w.team.length > 80) errs.push(`Победитель ${i + 1}: название команды от 1 до 80 символов`);
    if ((w.project ?? "").length > 140) errs.push(`Победитель ${i + 1}: проект не более 140 символов`);
    if ((w.members ?? "").length > 200) errs.push(`Победитель ${i + 1}: участники не более 200 символов`);
    if ((w.prize ?? "").length > 80) errs.push(`Победитель ${i + 1}: приз не более 80 символов`);
  });
  if (c.program.length > 40) errs.push("В программе может быть не более 40 пунктов");
  c.program.forEach((it, i) => {
    const t = it.title.trim();
    if (t.length < 1 || t.length > 140) errs.push(`Программа, пункт ${i + 1}: название от 1 до 140 символов`);
    if (it.time.length > 20) errs.push(`Программа, пункт ${i + 1}: время не более 20 символов`);
    if ((it.speaker ?? "").length > 80) errs.push(`Программа, пункт ${i + 1}: спикер не более 80 символов`);
    if ((it.note ?? "").length > 200) errs.push(`Программа, пункт ${i + 1}: заметка не более 200 символов`);
  });
  if (c.goals.length < 1) errs.push("Выберите хотя бы одну цель участников");
  if (c.scenario === "custom" && weightSum(c.weights) <= 0) errs.push("Хотя бы один вес должен быть больше нуля");
  errs.push(...validateCardDesign(c.card_design));
  errs.push(...validateHub(c.hub_blocks, c.hub_style));
  const ct = c.certificate.title.trim();
  if (ct.length < 1 || ct.length > 80) errs.push("Сертификат: заголовок от 1 до 80 символов");
  if (c.certificate.signer.trim().length > 80) errs.push("Сертификат: подпись не более 80 символов");
  if (c.fields.length > 8) errs.push("В анкете может быть не более 8 вопросов");
  const ids = new Set<string>();
  c.fields.forEach((f, i) => {
    const n = i + 1;
    const label = f.label.trim();
    if (label.length < 1 || label.length > 80) errs.push(`Вопрос ${n}: название от 1 до 80 символов`);
    if (!/^[a-z][a-z0-9_]{0,29}$/.test(f.id) || ids.has(f.id)) errs.push(`Вопрос ${n}: некорректный или повторяющийся id`);
    ids.add(f.id);
    if (f.type === "select") {
      const o = f.options;
      if (o.length < 1) errs.push(`Вопрос ${n}: у списка должен быть хотя бы один вариант`);
      else if (o.length > 20) errs.push(`Вопрос ${n}: не более 20 вариантов`);
      else if (o.some((x) => x.length < 1 || x.length > 40)) errs.push(`Вопрос ${n}: вариант — от 1 до 40 символов`);
    }
  });
  return errs;
}

const TR: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m",
  н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch",
  ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};

/** id вопроса из названия: латиница, snake_case, уникальный. */
export function makeFieldId(label: string, existing: string[]): string {
  let base = label
    .toLowerCase()
    .split("")
    .map((ch) => (ch in TR ? TR[ch] : ch))
    .join("")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
  if (!/^[a-z]/.test(base)) base = base ? `f_${base}` : "field";
  let id = base.slice(0, 30);
  let n = 2;
  while (existing.includes(id)) id = `${base.slice(0, 26)}_${n++}`;
  return id;
}

export function newField(existing: FormField[]): FormField {
  const ids = existing.map((f) => f.id);
  let n = existing.length + 1;
  let id = `field_${n}`;
  while (ids.includes(id)) id = `field_${++n}`;
  return { id, label: "", type: "text", options: [], required: false, allow_other: true };
}

/** Ресайз картинки до 256px и data URL ≤ 300 000 символов. */
export async function resizeImageToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Нужен файл-изображение (PNG, JPG, WebP или SVG)");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Не удалось прочитать изображение"));
      el.src = url;
    });
    const w0 = img.naturalWidth || 256;
    const h0 = img.naturalHeight || 256;
    let max = 256;
    for (let attempt = 0; attempt < 4; attempt++) {
      const k = Math.min(1, max / Math.max(w0, h0));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w0 * k));
      canvas.height = Math.max(1, Math.round(h0 * k));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Браузер не поддерживает обработку изображений");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const [type, q] of [["image/png", undefined], ["image/webp", 0.85], ["image/jpeg", 0.8]] as const) {
        const data = canvas.toDataURL(type, q);
        if (data.startsWith(`data:${type}`) && data.length <= 300000) return data;
      }
      max = Math.round(max * 0.7);
    }
    throw new Error("Изображение слишком тяжёлое, выберите другое");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Фото для лицевой стороны карты: ≤1024px, JPEG ~0.85, укладываемся в лимит сервера. */
export async function resizeCardImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Нужен файл-изображение (PNG, JPG или WebP)");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Не удалось прочитать изображение"));
      el.src = url;
    });
    const w0 = img.naturalWidth || 1024;
    const h0 = img.naturalHeight || 1024;
    let max = 1024;
    let q = 0.85;
    for (let attempt = 0; attempt < 6; attempt++) {
      const k = Math.min(1, max / Math.max(w0, h0));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w0 * k));
      canvas.height = Math.max(1, Math.round(h0 * k));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Браузер не поддерживает обработку изображений");
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", q);
      if (data.length <= CARD_IMAGE_MAX - 2000) return data;
      max = Math.round(max * 0.8);
      q = Math.max(0.6, q - 0.05);
    }
    throw new Error("Изображение слишком тяжёлое, выберите другое");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Сжатие фото для галереи: до 1600px по длинной стороне, JPEG ~0.82 (серверный лимит 1.5 МБ). */
export async function resizeGalleryPhoto(file: File): Promise<{ data_url: string; width: number; height: number }> {
  if (!file.type.startsWith("image/")) throw new Error(`«${file.name}»: нужен файл-изображение`);
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`«${file.name}»: не удалось прочитать изображение`));
      el.src = url;
    });
    const w0 = img.naturalWidth || 1600;
    const h0 = img.naturalHeight || 1200;
    let max = 1600;
    let q = 0.82;
    for (let attempt = 0; attempt < 5; attempt++) {
      const k = Math.min(1, max / Math.max(w0, h0));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w0 * k));
      canvas.height = Math.max(1, Math.round(h0 * k));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Браузер не поддерживает обработку изображений");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", q);
      // base64 ≈ 4/3 от байт; лимит сервера 1.5 МБ
      if ((data.length * 3) / 4 <= 1_400_000) return { data_url: data, width: canvas.width, height: canvas.height };
      max = Math.round(max * 0.8);
      q = Math.max(0.6, q - 0.05);
    }
    throw new Error(`«${file.name}»: слишком тяжёлое изображение`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---- подсказки для анкеты участника (быстрый выбор) ----
export const INTEREST_SUGGESTIONS = [
  "AI", "ML", "Data Science", "Web", "Mobile", "Backend", "Frontend", "DevOps", "Cybersecurity", "GameDev",
  "Blockchain", "FinTech", "EdTech", "HealthTech", "GreenTech", "E-commerce", "SaaS", "Design", "UX/UI", "Product",
  "Marketing", "Sales", "Startups", "Investments", "Hardware", "IoT", "Robotics", "Open Source", "Career", "Hackathons",
];
export const SKILL_SUGGESTIONS = [
  "Python", "JavaScript", "TypeScript", "React", "Next.js", "Node.js", "Java", "Go", "C#", "Kotlin", "Swift", "Flutter",
  "SQL", "PostgreSQL", "Docker", "Kubernetes", "AWS", "Figma", "PyTorch", "TensorFlow", "LLM", "Excel", "Power BI",
  "SEO", "SMM", "Copywriting", "Public speaking", "Project management",
];
