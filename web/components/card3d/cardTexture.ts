// Рисует лицо и оборот карты в <canvas>. Логические координаты 1000 × 630.5, масштаб = width / 1000.
import QRCode from "qrcode";
import type { CardDesign } from "@/lib/api";
import { CARD_FONT_FAMILY } from "@/lib/fonts";

export const CARD_RATIO = 85.6 / 54; // ID-1
export const LW = 1000;
export const LH = LW / CARD_RATIO;

export interface CardEvent {
  name: string;
  tagline?: string | null;
  logo?: string | null;
  accent: string;
}

export interface CardPerson {
  name: string;
  role?: string | null;
  /** порядковый номер или код карты */
  number?: number | string | null;
  code?: string;
  qrUrl: string;
}

export type Layer = "full" | "bg" | "content";

export const BRAND = "SmartMeet";

/* ---------------- цвет ---------------- */
function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function toHex(c: number[]): string {
  return "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}
/** amt>0 — к белому, amt<0 — к чёрному */
export function shade(hex: string, amt: number): string {
  const c = rgb(hex);
  const t = amt < 0 ? 0 : 255;
  const k = Math.abs(amt);
  return toHex(c.map((v) => v + (t - v) * k));
}
export function rgba(hex: string, a: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/* ---------------- шрифты ---------------- */
type Ctx = CanvasRenderingContext2D;
const MONO = CARD_FONT_FAMILY.mono;
const INTER = CARD_FONT_FAMILY.inter;

function titleFont(d: CardDesign, size: number): string {
  const f = CARD_FONT_FAMILY[d.font];
  return `${f.weight} ${size}px ${f.family}, system-ui, sans-serif`;
}
const bodyFont = (size: number, w = 600) => `${w} ${size}px ${INTER.family}, system-ui, sans-serif`;
const monoFont = (size: number) => `${MONO.weight} ${size}px ${MONO.family}, ui-monospace, monospace`;

const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T | void> =>
  Promise.race([p, new Promise<void>((r) => setTimeout(r, ms))]);

/** Дождаться нужных шрифтов (с кириллицей) до отрисовки. */
export async function ensureFonts(design: CardDesign, texts: string[]): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  const sample = texts.join(" ") + " АаЯя Aa 0123456789 №";
  const f = CARD_FONT_FAMILY[design.font];
  const jobs = [
    document.fonts.load(`${f.weight} 40px ${f.family}`, sample),
    document.fonts.load(`600 40px ${INTER.family}`, sample),
    document.fonts.load(`${MONO.weight} 40px ${MONO.family}`, "№ 0123456789 ABCDEFGH"),
  ];
  await withTimeout(Promise.allSettled(jobs).then(() => document.fonts.ready), 3500);
}

/* ---------------- изображения ---------------- */
const imgCache = new Map<string, Promise<HTMLImageElement | null>>();
export function loadImage(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  let p = imgCache.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const el = new Image();
      if (!src.startsWith("data:")) el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = src;
    });
    imgCache.set(src, p);
    if (imgCache.size > 12) imgCache.delete(imgCache.keys().next().value as string);
  }
  return p;
}

/* ---------------- примитивы ---------------- */
function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function coverDraw(ctx: Ctx, img: CanvasImageSource, iw: number, ih: number, x: number, y: number, w: number, h: number) {
  const k = Math.max(w / iw, h / ih);
  const dw = iw * k;
  const dh = ih * k;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function setSpacing(ctx: Ctx, px: number) {
  if ("letterSpacing" in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = `${px}px`;
}

function wrap(ctx: Ctx, text: string, maxW: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (ctx.measureText(t).width <= maxW || !cur) cur = t;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Подбирает размер и перенос: не более maxLines строк, шире maxW не выходит. */
function fitLines(ctx: Ctx, text: string, fontOf: (s: number) => string, maxW: number, start: number, min: number, maxLines: number) {
  for (let s = start; s >= min; s -= 2) {
    ctx.font = fontOf(s);
    const lines = wrap(ctx, text, maxW);
    if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= maxW)) return { size: s, lines };
  }
  ctx.font = fontOf(min);
  let lines = wrap(ctx, text, maxW).slice(0, maxLines);
  const last = lines.length - 1;
  while (last >= 0 && ctx.measureText(lines[last] + "…").width > maxW && lines[last].length > 1) lines[last] = lines[last].slice(0, -1);
  if (last >= 0 && wrap(ctx, text, maxW).length > maxLines) lines[last] += "…";
  lines = lines.filter(Boolean);
  return { size: min, lines };
}

/** Знак бесконтактной оплаты / NFC. cx,cy — центр, r — размер. */
export function drawNfc(ctx: Ctx, cx: number, cy: number, r: number, color: string, alpha = 0.9) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = r * 0.16;
  ctx.lineCap = "round";
  for (let i = 0; i < 4; i++) {
    const rad = r * (0.32 + i * 0.22);
    ctx.beginPath();
    ctx.arc(cx - r * 0.5, cy, rad, -0.62, 0.62);
    ctx.stroke();
  }
  ctx.restore();
}

let noiseTile: HTMLCanvasElement | null = null;
function getNoise(): HTMLCanvasElement {
  if (noiseTile) return noiseTile;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d")!;
  const id = x.createImageData(256, 256);
  for (let i = 0; i < id.data.length; i += 4) {
    const v = Math.random() < 0.5 ? 0 : 255;
    id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
    id.data[i + 3] = Math.random() * 34;
  }
  x.putImageData(id, 0, 0);
  noiseTile = c;
  return c;
}

/** Плетение карбона: одна ячейка = пара нитей. gray=true — карта высот для bumpMap. */
function weaveTile(cell: number, gray: boolean): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = Math.max(4, Math.round(cell * 2));
  const x = c.getContext("2d")!;
  const n = c.width / 2;
  const edge = gray ? "#000" : "#010102";
  const mid = gray ? "#fff" : "#4a4d58";
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      const horizontal = (i + j) % 2 === 0;
      const g = horizontal ? x.createLinearGradient(0, j * n, 0, j * n + n) : x.createLinearGradient(i * n, 0, i * n + n, 0);
      g.addColorStop(0, edge);
      g.addColorStop(0.5, mid);
      g.addColorStop(1, edge);
      x.fillStyle = g;
      x.fillRect(i * n, j * n, n, n);
    }
  }
  return c;
}

export function drawBump(canvas: HTMLCanvasElement, width: number) {
  canvas.width = width;
  canvas.height = Math.round(width / CARD_RATIO);
  const ctx = canvas.getContext("2d")!;
  const pat = ctx.createPattern(weaveTile((8 * width) / LW, true), "repeat");
  ctx.fillStyle = pat ?? "#888";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

/* ---------------- фон ---------------- */
function drawBase(ctx: Ctx, d: CardDesign, accent: string, side: "front" | "back") {
  const base = d.base;
  const dark = luminance(base) < 0.5;
  // базовый градиент
  const g = ctx.createLinearGradient(0, 0, LW, LH);
  g.addColorStop(0, shade(base, dark ? 0.16 : 0.1));
  g.addColorStop(0.55, base);
  g.addColorStop(1, shade(base, -0.34));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, LW, LH);

  if (d.material === "carbon") {
    const s = ctx.getTransform().a;
    const pat = ctx.createPattern(weaveTile(8 * s, false), "repeat");
    if (pat) {
      ctx.save();
      ctx.scale(1 / s, 1 / s);
      ctx.globalAlpha = 1;
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, LW * s, LH * s);
      ctx.restore();
    }
    // подкрашиваем плетение цветом карты
    ctx.save();
    ctx.globalCompositeOperation = "color";
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, LW, LH);
    ctx.restore();
    ctx.fillStyle = "rgba(0,0,0,0.72)";
    ctx.fillRect(0, 0, LW, LH);
    const v = ctx.createRadialGradient(LW * 0.3, LH * 0.2, 40, LW * 0.5, LH * 0.5, LW * 0.8);
    v.addColorStop(0, "rgba(255,255,255,0.05)");
    v.addColorStop(1, "rgba(0,0,0,0.5)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, LW, LH);
  }

  // акцентное свечение
  const glow = ctx.createRadialGradient(side === "front" ? LW * 0.88 : LW * 0.1, LH * 1.0, 10, side === "front" ? LW * 0.88 : LW * 0.1, LH * 1.0, LW * 0.75);
  glow.addColorStop(0, rgba(accent, d.material === "carbon" ? 0.08 : 0.3));
  glow.addColorStop(1, rgba(accent, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, LW, LH);

  // тонкие концентрические линии (гравировка)
  if (d.material !== "carbon") {
    ctx.save();
    ctx.strokeStyle = d.material === "glass" ? "rgba(255,255,255,0.10)" : rgba(dark ? "#ffffff" : "#000000", 0.055);
    ctx.lineWidth = 1.4;
    const cx = side === "front" ? LW + 40 : -40;
    for (let r = 120; r < 760; r += 22) {
      ctx.beginPath();
      ctx.arc(cx, -30, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (d.material === "metal") {
    // шлифованный металл
    ctx.save();
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 520; i++) {
      const y = rnd() * LH;
      ctx.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.06)";
      ctx.fillRect(0, y, LW, 0.5 + rnd() * 1.6);
    }
    const sheen = ctx.createLinearGradient(0, 0, LW, 0);
    sheen.addColorStop(0, "rgba(255,255,255,0)");
    sheen.addColorStop(0.35, "rgba(255,255,255,0.10)");
    sheen.addColorStop(0.5, "rgba(255,255,255,0)");
    sheen.addColorStop(0.8, "rgba(255,255,255,0.07)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, LW, LH);
    ctx.restore();
  }

  if (d.material === "glass") {
    const st = ctx.createLinearGradient(0, 0, LW, LH);
    st.addColorStop(0.2, "rgba(255,255,255,0.0)");
    st.addColorStop(0.32, "rgba(255,255,255,0.20)");
    st.addColorStop(0.4, "rgba(255,255,255,0.0)");
    ctx.fillStyle = st;
    ctx.fillRect(0, 0, LW, LH);
  }

  // зерно
  const s = ctx.getTransform().a;
  ctx.save();
  ctx.scale(1 / s, 1 / s);
  const np = ctx.createPattern(getNoise(), "repeat");
  if (np) {
    ctx.globalAlpha = d.material === "matte" ? 1 : d.material === "glossy" || d.material === "glass" ? 0.25 : 0.6;
    ctx.fillStyle = np;
    ctx.fillRect(0, 0, LW * s, LH * s);
  }
  ctx.restore();

  // внутренняя кромка
  ctx.save();
  rrect(ctx, 14, 14, LW - 28, LH - 28, 30);
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

async function drawPhoto(ctx: Ctx, d: CardDesign) {
  const img = await loadImage(d.image);
  if (!img) return;
  ctx.save();
  ctx.globalAlpha = d.image_opacity;
  coverDraw(ctx, img, img.naturalWidth, img.naturalHeight, 0, 0, LW, LH);
  ctx.restore();
  if (d.layout === "image") return; // готовый макет: не затемняем, текст уже на картинке
  // затемнение снизу для читаемости текста
  const sc = ctx.createLinearGradient(0, LH * 0.35, 0, LH);
  sc.addColorStop(0, "rgba(0,0,0,0)");
  sc.addColorStop(1, `rgba(0,0,0,${0.62 * Math.max(0.35, d.image_opacity)})`);
  ctx.fillStyle = sc;
  ctx.fillRect(0, 0, LW, LH);
}

/* ---------------- логотип ---------------- */
async function drawLogo(ctx: Ctx, ev: CardEvent, d: CardDesign, cx: number, cy: number, size: number, align: "left" | "center") {
  const x = align === "left" ? cx : cx - size / 2;
  const y = cy - size / 2;
  const img = await loadImage(ev.logo);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  rrect(ctx, x, y, size, size, size * 0.24);
  if (img) {
    ctx.fillStyle = "rgba(255,255,255,0.94)";
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.clip();
    const pad = size * 0.1;
    const k = Math.min((size - pad * 2) / img.naturalWidth, (size - pad * 2) / img.naturalHeight);
    const w = img.naturalWidth * k;
    const h = img.naturalHeight * k;
    ctx.drawImage(img, x + (size - w) / 2, y + (size - h) / 2, w, h);
  } else {
    const g = ctx.createLinearGradient(x, y, x + size, y + size);
    g.addColorStop(0, shade(ev.accent, 0.18));
    g.addColorStop(1, shade(ev.accent, -0.3));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = titleFont(d, size * 0.46);
    ctx.fillText((ev.name.trim()[0] ?? "S").toUpperCase(), x + size / 2, y + size / 2 + size * 0.03);
  }
  ctx.restore();
  ctx.save();
  rrect(ctx, x, y, size, size, size * 0.24);
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function micro(ctx: Ctx, text: string, x: number, y: number, color: string, align: CanvasTextAlign = "right") {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.55;
  ctx.font = bodyFont(16, 700);
  setSpacing(ctx, 5);
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  // letterSpacing сдвигает выравнивание вправо — компенсируем
  ctx.fillText(text.toUpperCase(), align === "right" ? x + 5 : align === "center" ? x + 2.5 : x, y);
  ctx.restore();
}

/* ---------------- ЛИЦО ---------------- */
export function frontTexts(d: CardDesign, ev: CardEvent): { title: string; subtitle: string } {
  return { title: d.title?.trim() || ev.name, subtitle: d.subtitle?.trim() || ev.tagline?.trim() || "" };
}

export async function drawFront(canvas: HTMLCanvasElement, width: number, d: CardDesign, ev: CardEvent, layer: Layer = "full") {
  const { title, subtitle } = frontTexts(d, ev);
  await ensureFonts(d, [title, subtitle, ev.name]);
  const [photo] = await Promise.all([layer === "bg" ? null : loadImage(d.image), loadImage(ev.logo)]);
  canvas.width = width;
  canvas.height = Math.round(width / CARD_RATIO);
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(width / LW, 0, 0, width / LW, 0, 0);
  ctx.clearRect(0, 0, LW, LH);

  if (layer !== "content") drawBase(ctx, d, ev.accent, "front");
  if (layer !== "bg") await drawPhoto(ctx, d);
  if (layer === "bg") return;

  const fg = d.text_color;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = fg;
  const hasPhoto = !!d.image;
  if (d.layout === "image" && photo) return; // «Своя картинка»: макет организатора целиком, без нашего текста поверх
  const shadow = () => {
    ctx.shadowColor = hasPhoto ? "rgba(0,0,0,0.55)" : "rgba(0,0,0,0.28)";
    ctx.shadowBlur = hasPhoto ? 22 : 12;
    ctx.shadowOffsetY = 3;
  };
  const noShadow = () => {
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  };

  if (d.layout === "classic") {
    await drawLogo(ctx, ev, d, 60, 60 + 44, 88, "left");
    drawNfc(ctx, 900, 104, 56, fg, 0.85);
    ctx.textAlign = "left";
    const t = fitLines(ctx, title, (s) => titleFont(d, s), 780, 84, 40, 2);
    const subY = 560;
    const hasSub = !!subtitle;
    const lh = t.size * 1.12;
    const firstY = (hasSub ? subY - 52 : subY) - (t.lines.length - 1) * lh;
    // акцентная черта
    ctx.fillStyle = ev.accent;
    rrect(ctx, 60, firstY - t.size - 30, 72, 7, 3.5);
    ctx.fill();
    ctx.fillStyle = fg;
    shadow();
    ctx.font = titleFont(d, t.size);
    t.lines.forEach((l, i) => ctx.fillText(l, 60, firstY + i * lh));
    if (hasSub) {
      ctx.globalAlpha = 0.82;
      const sFit = fitLines(ctx, subtitle, (s) => bodyFont(s, 500), 640, 30, 20, 1);
      ctx.font = bodyFont(sFit.size, 500);
      ctx.fillText(sFit.lines[0] ?? "", 60, subY);
      ctx.globalAlpha = 1;
    }
    noShadow();
    micro(ctx, BRAND, 940, 568, fg);
  } else if (d.layout === "centered") {
    await drawLogo(ctx, ev, d, 500, 150, 120, "center");
    ctx.textAlign = "center";
    const t = fitLines(ctx, title, (s) => titleFont(d, s), 800, 78, 38, 2);
    const lh = t.size * 1.12;
    const y0 = 330 + t.size * 0.35;
    shadow();
    ctx.fillStyle = fg;
    ctx.font = titleFont(d, t.size);
    t.lines.forEach((l, i) => ctx.fillText(l, 500, y0 + i * lh));
    let ey = y0 + (t.lines.length - 1) * lh;
    if (subtitle) {
      ctx.globalAlpha = 0.82;
      const sFit = fitLines(ctx, subtitle, (s) => bodyFont(s, 500), 760, 30, 20, 1);
      ctx.font = bodyFont(sFit.size, 500);
      ey += 58;
      ctx.fillText(sFit.lines[0] ?? "", 500, ey);
      ctx.globalAlpha = 1;
    }
    noShadow();
    ctx.fillStyle = ev.accent;
    rrect(ctx, 464, ey + 34, 72, 7, 3.5);
    ctx.fill();
    drawNfc(ctx, 500, 566, 34, fg, 0.7);
    micro(ctx, BRAND, 500, 598, fg, "center");
  } else {
    await drawLogo(ctx, ev, d, 500, 252, 200, "center");
    ctx.textAlign = "center";
    const t = fitLines(ctx, title, (s) => titleFont(d, s), 780, 50, 28, 1);
    shadow();
    ctx.fillStyle = fg;
    ctx.font = titleFont(d, t.size);
    ctx.fillText(t.lines[0] ?? "", 500, 456);
    noShadow();
    micro(ctx, BRAND, 500, 580, fg, "center");
  }
}

/* ---------------- ОБОРОТ ---------------- */
export function formatNumber(n: number | string | null | undefined): string {
  if (n === null || n === undefined || n === "") return "";
  return typeof n === "number" ? `№ ${String(n).padStart(3, "0")}` : `№ ${n}`;
}

export async function drawBack(canvas: HTMLCanvasElement, width: number, d: CardDesign, ev: CardEvent, person: CardPerson | undefined, layer: Layer = "full") {
  const p: CardPerson = person ?? { name: "Имя участника", role: "Роль", number: 14, qrUrl: "https://smartmeet.app/c/DEMO2025" };
  await ensureFonts(d, [p.name, p.role ?? "", ev.name]);
  await loadImage(ev.logo);
  canvas.width = width;
  canvas.height = Math.round(width / CARD_RATIO);
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(width / LW, 0, 0, width / LW, 0, 0);
  ctx.clearRect(0, 0, LW, LH);
  if (layer !== "content") {
    drawBase(ctx, { ...d, image: null }, ev.accent, "back");
    // затемнение: оборот спокойнее лица
    ctx.fillStyle = d.material === "glass" ? "rgba(0,0,0,0.0)" : "rgba(0,0,0,0.22)";
    ctx.fillRect(0, 0, LW, LH);
  }
  if (layer === "bg") return;

  const fg = d.text_color;
  ctx.textBaseline = "alphabetic";

  // шапка: событие
  ctx.textAlign = "left";
  ctx.fillStyle = fg;
  ctx.globalAlpha = 0.7;
  ctx.font = bodyFont(22, 600);
  const evFit = fitLines(ctx, ev.name, (s) => bodyFont(s, 600), 480, 22, 16, 1);
  ctx.font = bodyFont(evFit.size, 600);
  ctx.fillText(evFit.lines[0] ?? "", 60, 92);
  ctx.globalAlpha = 1;
  ctx.fillStyle = ev.accent;
  rrect(ctx, 60, 110, 56, 6, 3);
  ctx.fill();

  // NFC
  drawNfc(ctx, 566, 86, 46, fg, 0.85);

  // имя и роль
  ctx.fillStyle = fg;
  ctx.shadowColor = "rgba(0,0,0,0.3)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 2;
  const nm = fitLines(ctx, p.name, (s) => titleFont(d, s), 520, 58, 30, 3);
  const lh = nm.size * 1.12;
  const nameTop = 250;
  ctx.font = titleFont(d, nm.size);
  nm.lines.forEach((l, i) => ctx.fillText(l, 60, nameTop + i * lh));
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  const y = nameTop + (nm.lines.length - 1) * lh + 52;
  if (p.role) {
    ctx.globalAlpha = 0.85;
    const rf = fitLines(ctx, p.role, (s) => bodyFont(s, 500), 520, 30, 20, 2);
    ctx.font = bodyFont(rf.size, 500);
    rf.lines.forEach((l, i) => ctx.fillText(l, 60, y + i * rf.size * 1.25));
    ctx.globalAlpha = 1;
  }

  // номер
  const num = formatNumber(p.number ?? p.code);
  if (num) {
    ctx.font = monoFont(40);
    setSpacing(ctx, 3);
    ctx.fillStyle = ev.accent === "#000000" ? fg : shade(ev.accent, luminance(d.base) < 0.5 ? 0.25 : -0.2);
    ctx.fillText(num, 60, 548);
    setSpacing(ctx, 0);
  }

  // QR
  const q = 276;
  const qx = 1000 - 60 - q;
  const qy = 160;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  rrect(ctx, qx, qy, q, q, 22);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();
  try {
    const qr = QRCode.create(p.qrUrl, { errorCorrectionLevel: "M" });
    const n = qr.modules.size;
    const data = qr.modules.data;
    const pad = 20;
    const cell = (q - pad * 2) / n;
    ctx.fillStyle = "#070b18";
    for (let r = 0; r < n; r++) {
      let c = 0;
      while (c < n) {
        if (data[r * n + c]) {
          let w = 1;
          while (c + w < n && data[r * n + c + w]) w++;
          // +0.4: без швов между модулями при масштабировании
          ctx.fillRect(qx + pad + c * cell, qy + pad + r * cell, w * cell + 0.4, cell + 0.4);
          c += w;
        } else c++;
      }
    }
  } catch {}

  ctx.textAlign = "center";
  ctx.fillStyle = fg;
  ctx.globalAlpha = 0.6;
  ctx.font = bodyFont(18, 600);
  ctx.fillText("Приложите к телефону", qx + q / 2, qy + q + 40);
  ctx.globalAlpha = 1;
  micro(ctx, BRAND, 940, 568, fg);
}

/* ---------------- 2D-снимок (миниатюры, fallback) ---------------- */
export async function renderFaceCanvas(
  side: "front" | "back",
  d: CardDesign,
  ev: CardEvent,
  person: CardPerson | undefined,
  width: number,
): Promise<HTMLCanvasElement> {
  const c = document.createElement("canvas");
  if (side === "front") await drawFront(c, width, d, ev, "full");
  else await drawBack(c, width, d, ev, person, "full");
  return c;
}

export async function renderFaceUrl(side: "front" | "back", d: CardDesign, ev: CardEvent, person: CardPerson | undefined, width = 640): Promise<string> {
  const c = await renderFaceCanvas(side, d, ev, person, width);
  return c.toDataURL("image/jpeg", 0.9);
}
