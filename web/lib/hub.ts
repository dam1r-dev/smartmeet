// Конструктор публичной страницы события: блоки, стили, пресеты, валидация (зеркалит backend/app/schemas.py)
import type { CSSProperties } from "react";
import type { EventConfig, HubBlock, HubBlockType, HubBuiltinType, HubStyle, Phase } from "./api";

export const MAX_HUB_BLOCKS = 30;
const HEX = /^#[0-9a-fA-F]{6}$/;
const BLOCK_ID = /^[A-Za-z0-9_-]{1,40}$/;
const COUNTDOWN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export const BUILTIN_TYPES: HubBuiltinType[] = ["hero", "cta", "gallery", "media_button", "program", "winners", "materials", "participants", "map"];
export const CUSTOM_TYPES: HubBlockType[] = ["text", "video", "image", "button", "countdown", "faq", "partners"];
export const ALL_BLOCK_TYPES: HubBlockType[] = [...BUILTIN_TYPES, ...CUSTOM_TYPES];

export const BLOCK_META: Record<HubBlockType, { label: string; icon: string; hint: string }> = {
  hero: { label: "Шапка", icon: "🏷️", hint: "Логотип, название, дата и место" },
  cta: { label: "Кнопка входа", icon: "🚪", hint: "Найти знакомства / открыть ленту" },
  gallery: { label: "Галерея", icon: "🖼️", hint: "Фото, загруженные в «Галерею»" },
  media_button: { label: "Кнопка «Фото и видео»", icon: "📁", hint: "Ссылка на диск из «О событии»" },
  program: { label: "Программа", icon: "🗓️", hint: "Из раздела «О событии»" },
  winners: { label: "Победители", icon: "🏆", hint: "Из раздела «Победители»" },
  materials: { label: "Материалы", icon: "📎", hint: "Фото, видео и ссылки события" },
  participants: { label: "Участники", icon: "👥", hint: "Публичный список участников" },
  map: { label: "Карта мероприятия", icon: "🗺️", hint: "Кнопка на живую карту (раздел «Карта мероприятия» в кабинете)" },
  text: { label: "Текст", icon: "📝", hint: "Абзацы простого текста" },
  video: { label: "Видео", icon: "▶️", hint: "YouTube, Vimeo или файл .mp4" },
  image: { label: "Картинка", icon: "🌄", hint: "Из галереи или по ссылке" },
  button: { label: "Кнопка-ссылка", icon: "🔗", hint: "Любая https-ссылка" },
  countdown: { label: "Обратный отсчёт", icon: "⏳", hint: "Дни, часы, минуты до старта" },
  faq: { label: "Вопросы и ответы", icon: "❓", hint: "Раскрывающиеся вопросы" },
  partners: { label: "Партнёры", icon: "🤝", hint: "Логотипы или названия" },
};

export function isBuiltin(t: string): t is HubBuiltinType {
  return (BUILTIN_TYPES as string[]).includes(t);
}

/** Раскладка по умолчанию (как до появления конструктора); порядок зависит от фазы. */
export function defaultBlocks(phase: Phase): HubBlock[] {
  const order: HubBuiltinType[] =
    phase === "finished"
      ? ["hero", "cta", "gallery", "media_button", "winners", "materials", "program", "participants"]
      : ["hero", "cta", "gallery", "media_button", "program", "winners", "materials", "participants"];
  const blocks: HubBlock[] = order.map((type) => ({ id: type, type }));
  blocks.splice(2, 0, { id: "map", type: "map" }); // кнопка карты — сразу после кнопки входа
  return blocks;
}

export function newBlockId(type: string, existing: string[]): string {
  let n = existing.length + 1;
  let id = `${type}_${n}`;
  while (existing.includes(id)) id = `${type}_${++n}`;
  return id;
}

export function newBlock(type: HubBlockType, existing: HubBlock[], cfg?: Pick<EventConfig, "event_date">): HubBlock {
  const id = isBuiltin(type) && !existing.some((b) => b.id === type) ? type : newBlockId(type, existing.map((b) => b.id));
  switch (type) {
    case "text": return { id, type, body: "Текст блока", align: "left" };
    case "video": return { id, type, url: "" };
    case "image": return { id, type, photo_id: null, url: null };
    case "button": return { id, type, label: "Кнопка", url: "", style: "primary" };
    case "countdown": return { id, type, target: `${cfg?.event_date || tomorrowIso()}T10:00`, label: null };
    case "faq": return { id, type, items: [{ q: "Вопрос", a: "Ответ" }] };
    case "partners": return { id, type, items: [{ name: "Партнёр", logo_url: null, photo_id: null, url: null }] };
    default: return { id, type } as HubBlock;
  }
}

function tomorrowIso(): string {
  const d = new Date(Date.now() + 86_400_000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Нормализация блоков из сети: неизвестные типы отбрасываются (прямая совместимость), поля добиваются. */
export function normalizeBlocks(raw: unknown): HubBlock[] | null {
  if (!Array.isArray(raw)) return null;
  const out: HubBlock[] = [];
  for (const b of raw as Record<string, unknown>[]) {
    if (!b || typeof b !== "object" || typeof b.id !== "string" || typeof b.type !== "string") continue;
    if (!(ALL_BLOCK_TYPES as string[]).includes(b.type)) continue;
    const base = { id: b.id, hidden: b.hidden === true, title: typeof b.title === "string" && b.title ? b.title : null };
    const s = (v: unknown) => (typeof v === "string" ? v : "");
    const sn = (v: unknown) => (typeof v === "string" && v ? v : null);
    switch (b.type as HubBlockType) {
      case "text": out.push({ ...base, type: "text", body: s(b.body), align: b.align === "center" ? "center" : "left" }); break;
      case "video": out.push({ ...base, type: "video", url: s(b.url), caption: sn(b.caption) }); break;
      case "image": out.push({ ...base, type: "image", photo_id: sn(b.photo_id), url: sn(b.url), caption: sn(b.caption) }); break;
      case "button": out.push({ ...base, type: "button", label: s(b.label), url: s(b.url), style: b.style === "ghost" ? "ghost" : "primary" }); break;
      case "countdown": out.push({ ...base, type: "countdown", target: s(b.target), label: sn(b.label) }); break;
      case "faq":
        out.push({ ...base, type: "faq", items: (Array.isArray(b.items) ? b.items : []).map((i: Record<string, unknown>) => ({ q: s(i?.q), a: s(i?.a) })) });
        break;
      case "partners":
        out.push({
          ...base, type: "partners",
          items: (Array.isArray(b.items) ? b.items : []).map((i: Record<string, unknown>) => ({ name: s(i?.name), logo_url: sn(i?.logo_url), photo_id: sn(i?.photo_id), url: sn(i?.url) })),
        });
        break;
      default: out.push({ ...base, type: b.type as HubBuiltinType });
    }
  }
  return out;
}

export const DEFAULT_HUB_STYLE: HubStyle = { bg: null, bg2: null, accent2: null, text: null, card: "glass", radius: "lg", font: "default" };

export function normalizeStyle(raw: unknown): HubStyle | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<HubStyle>;
  const hex = (v: unknown) => (typeof v === "string" && HEX.test(v) ? v : null);
  return {
    bg: hex(r.bg), bg2: hex(r.bg2), accent2: hex(r.accent2), text: hex(r.text),
    card: r.card === "solid" || r.card === "outline" ? r.card : "glass",
    radius: r.radius === "sm" || r.radius === "md" ? r.radius : "lg",
    font: r.font === "rounded" || r.font === "serif" ? r.font : "default",
  };
}

const URL_RE = /^https:\/\/\S+$/;

export function validateHub(blocks: HubBlock[] | null | undefined, style: HubStyle | null | undefined): string[] {
  const errs: string[] = [];
  if (style) {
    (["bg", "bg2", "accent2", "text"] as const).forEach((k) => {
      const v = style[k];
      if (v && !HEX.test(v)) errs.push(`Оформление страницы: цвет «${k}» в формате #RRGGBB`);
    });
  }
  if (!blocks) return errs;
  if (blocks.length > MAX_HUB_BLOCKS) errs.push(`Блоков на странице не более ${MAX_HUB_BLOCKS}`);
  const ids = new Set<string>();
  const types = new Set<string>();
  blocks.forEach((b, i) => {
    const n = `Блок ${i + 1} («${BLOCK_META[b.type].label}»)`;
    if (!BLOCK_ID.test(b.id) || ids.has(b.id)) errs.push(`${n}: некорректный или повторяющийся id`);
    ids.add(b.id);
    if (isBuiltin(b.type)) {
      if (types.has(b.type)) errs.push(`${n}: этот блок можно добавить только один раз`);
      types.add(b.type);
    }
    if ((b.title ?? "").length > 80) errs.push(`${n}: заголовок не более 80 символов`);
    switch (b.type) {
      case "text":
        if (b.body.trim().length < 1 || b.body.length > 4000) errs.push(`${n}: текст от 1 до 4000 символов`);
        break;
      case "video":
        if (!URL_RE.test(b.url.trim()) || b.url.length > 500) errs.push(`${n}: ссылка только https://, до 500 символов`);
        if ((b.caption ?? "").length > 140) errs.push(`${n}: подпись не более 140 символов`);
        break;
      case "image":
        if (!b.photo_id && !b.url) errs.push(`${n}: выберите фото из галереи или вставьте https-ссылку`);
        if (b.url && (!URL_RE.test(b.url.trim()) || b.url.length > 500)) errs.push(`${n}: ссылка только https://, до 500 символов`);
        if ((b.caption ?? "").length > 140) errs.push(`${n}: подпись не более 140 символов`);
        break;
      case "button":
        if (b.label.trim().length < 1 || b.label.length > 40) errs.push(`${n}: текст кнопки от 1 до 40 символов`);
        if (!URL_RE.test(b.url.trim()) || b.url.length > 500) errs.push(`${n}: ссылка только https://, до 500 символов`);
        break;
      case "countdown":
        if (!COUNTDOWN.test(b.target) || Number.isNaN(new Date(b.target).getTime())) errs.push(`${n}: укажите дату и время старта`);
        if ((b.label ?? "").length > 60) errs.push(`${n}: подпись не более 60 символов`);
        break;
      case "faq":
        if (b.items.length > 20) errs.push(`${n}: не более 20 вопросов`);
        b.items.forEach((it, j) => {
          if (it.q.trim().length < 1 || it.q.length > 140) errs.push(`${n}, вопрос ${j + 1}: от 1 до 140 символов`);
          if (it.a.trim().length < 1 || it.a.length > 1000) errs.push(`${n}, ответ ${j + 1}: от 1 до 1000 символов`);
        });
        break;
      case "partners":
        if (b.items.length > 24) errs.push(`${n}: не более 24 партнёров`);
        b.items.forEach((it, j) => {
          if (it.name.trim().length < 1 || it.name.length > 60) errs.push(`${n}, партнёр ${j + 1}: название от 1 до 60 символов`);
          if (it.logo_url && (!URL_RE.test(it.logo_url) || it.logo_url.length > 500)) errs.push(`${n}, партнёр ${j + 1}: логотип только по https://`);
          if (it.url && (!URL_RE.test(it.url) || it.url.length > 500)) errs.push(`${n}, партнёр ${j + 1}: ссылка только https://`);
        });
        break;
    }
  });
  return errs;
}

/* ---------- видео ---------- */
export type VideoSrc = { kind: "iframe"; src: string } | { kind: "file"; src: string } | { kind: "link"; href: string };

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{1,12}$/;

export function parseVideo(raw: string): VideoSrc | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const parts = u.pathname.split("/").filter(Boolean);
  let yt: string | null = null;
  if (host === "youtu.be") yt = parts[0] ?? null;
  else if (host === "youtube.com" || host === "m.youtube.com") {
    if (parts[0] === "watch") yt = u.searchParams.get("v");
    else if (parts[0] === "shorts" || parts[0] === "embed") yt = parts[1] ?? null;
  }
  if (yt && YT_ID.test(yt)) return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${yt}` };
  let vm: string | null = null;
  if (host === "vimeo.com") vm = parts[0] ?? null;
  else if (host === "player.vimeo.com" && parts[0] === "video") vm = parts[1] ?? null;
  if (vm && VIMEO_ID.test(vm)) return { kind: "iframe", src: `https://player.vimeo.com/video/${vm}` };
  if (/\.(mp4|webm)$/i.test(u.pathname)) return { kind: "file", src: u.href };
  return { kind: "link", href: u.href };
}

/* ---------- оформление ---------- */
function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/** Цвет текста на кнопке акцентного цвета: тёмный или белый — что контрастнее. */
export function onAccent(accent: string, accent2?: string | null): string {
  const bg = accent2 && HEX.test(accent2) ? mixHex(accent, accent2) : accent;
  return contrast(bg, "#05070f") >= contrast(bg, "#ffffff") ? "#05070f" : "#ffffff";
}
function mixHex(a: string, b: string): string {
  const ch = (i: number) => Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, "0");
  return `#${ch(1)}${ch(3)}${ch(5)}`;
}

const RADIUS_PX = { sm: 12, md: 16, lg: 20 } as const;
export const FONT_STACKS = {
  rounded: 'ui-rounded, "SF Pro Rounded", "Hiragino Maru Gothic ProN", Quicksand, Nunito, "Segoe UI", system-ui, sans-serif',
  serif: 'Georgia, Cambria, "Times New Roman", Times, serif',
} as const;

export interface HubTheme {
  style: CSSProperties;
  data: Record<string, string>;
  bgLayer: string | null;
}

/** CSS-переменные и data-атрибуты для обёртки публичной страницы. null — стиль не задан (всё как раньше). */
export function hubTheme(st: HubStyle | null | undefined, accent: string): HubTheme | null {
  if (!st) return null;
  const bg = st.bg && HEX.test(st.bg) ? st.bg : null;
  const bg2 = st.bg2 && HEX.test(st.bg2) ? st.bg2 : null;
  const a2 = st.accent2 && HEX.test(st.accent2) ? st.accent2 : null;
  const explicitText = st.text && HEX.test(st.text) ? st.text : null;
  // светлый фон без явного цвета текста: автоматически тёмный текст, иначе не прочитать
  const text = explicitText ?? (bg && lum(bg) > 0.45 ? "#0f172a" : null);
  const v: Record<string, string> = {};
  const data: Record<string, string> = { "data-hub-card": st.card };
  if (bg) {
    v["--bg"] = bg;
    v["--bg2"] = bg2 ?? bg;
    v["--card"] = st.card === "glass" ? "color-mix(in srgb, var(--bg) 55%, transparent)" : "color-mix(in srgb, var(--bg) 88%, white 12%)";
    v["--border"] = "color-mix(in srgb, var(--text) 22%, transparent)";
    data["data-hub-bg"] = "1";
  }
  if (text) {
    v["--text"] = text;
    v["--text2"] = `color-mix(in srgb, ${text} 82%, transparent)`;
    v["--text3"] = `color-mix(in srgb, ${text} 60%, transparent)`;
    v["--border"] = "color-mix(in srgb, var(--text) 22%, transparent)";
  }
  if (bg || text) v["--hub-inner"] = "color-mix(in srgb, var(--text) 8%, transparent)";
  if (a2) { v["--accent2"] = a2; data["data-hub-a2"] = "1"; }
  v["--on-accent"] = onAccent(accent, a2);
  v["--hub-radius"] = `${RADIUS_PX[st.radius]}px`;
  data["data-hub-radius"] = st.radius;
  if (st.font !== "default") {
    v["--hub-font"] = FONT_STACKS[st.font];
    data["data-hub-font"] = st.font;
  }
  const bgLayer = bg ? (bg2 ? `linear-gradient(160deg, ${bg} 0%, ${bg2} 100%)` : bg) : null;
  return { style: v as CSSProperties, data, bgLayer };
}

export interface HubPreset { id: string; name: string; accent: string; style: HubStyle }
const P = (p: Partial<HubStyle>): HubStyle => ({ ...DEFAULT_HUB_STYLE, ...p });
export const HUB_PRESETS: HubPreset[] = [
  { id: "neon", name: "Ночной неон", accent: "#22e4ff", style: P({ bg: "#05070f", bg2: "#0b1a4d", accent2: "#8b5cff", text: "#eaf2ff" }) },
  { id: "kz", name: "Казахстан", accent: "#FEC50C", style: P({ bg: "#032b38", bg2: "#006d85", accent2: "#00AFCA", text: "#eafaff", card: "solid", radius: "md" }) },
  { id: "sunset", name: "Закат", accent: "#ffb347", style: P({ bg: "#2a1040", bg2: "#c2415a", accent2: "#ff6b6b", text: "#fff7f0" }) },
  { id: "light", name: "Минимал светлый", accent: "#2563eb", style: P({ bg: "#f6f7f9", text: "#111827", card: "solid", radius: "md" }) },
  { id: "forest", name: "Лес", accent: "#7bd88f", style: P({ bg: "#0f2a1f", bg2: "#1d4d36", accent2: "#d9f99d", text: "#ecfdf5", font: "rounded" }) },
  { id: "narxoz", name: "Narxoz", accent: "#e11d48", style: P({ bg: "#14080b", bg2: "#3a0d16", accent2: "#9f1239", text: "#ffffff", card: "solid", radius: "sm" }) },
];
