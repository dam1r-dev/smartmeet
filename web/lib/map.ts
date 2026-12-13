// Карта мероприятия: детерминированная раскладка узлов, цвета, сжатие плана (без внешних библиотек)
import type { MapData, MapNode, MapZone } from "./api";

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const RING_COLORS = ["#22e4ff", "#8b5cff", "#1fd1a5", "#ff5ccf", "#ffb020", "#ff6b6b", "#5ea0ff", "#a3e635"];
export const ringColor = (id: string) => RING_COLORS[hashStr(id) % RING_COLORS.length];
export const zoneColor = (z: MapZone, i: number) => z.color || RING_COLORS[i % RING_COLORS.length];

export interface Placed { node: MapNode; x: number; y: number; zone: string | null; color: string }
export interface Layout {
  placed: Placed[];
  /** радиус кластера вокруг центра зоны (px) */
  radius: Record<string, number>;
  /** нет зон: все в одном облаке по центру */
  free: boolean;
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/**
 * Раскладка в пикселях контейнера W×H. Люди в зоне — подсолнух (phyllotaxis) вокруг центра зоны,
 * порядок по хэшу id (стабилен между опросами). Без отметки — по периметру («орбита» В пути).
 */
export function computeLayout(data: Pick<MapData, "nodes" | "zones">, W: number, H: number, size: number): Layout {
  const { nodes, zones } = data;
  const zi = new Map(zones.map((z, i) => [z.id, i]));
  const free = zones.length === 0;
  const sorted = [...nodes].sort((a, b) => hashStr(a.id) - hashStr(b.id) || (a.id < b.id ? -1 : 1));
  const byZone = new Map<string, MapNode[]>();
  const away: MapNode[] = [];
  for (const n of sorted) {
    if (!free && n.zone_id && zi.has(n.zone_id)) byZone.set(n.zone_id, [...(byZone.get(n.zone_id) ?? []), n]);
    else away.push(n);
  }
  const pad = size * 0.7;
  const clampX = (x: number) => Math.max(pad, Math.min(W - pad, x));
  const clampY = (y: number) => Math.max(pad, Math.min(H - pad, y));
  const step = size * 0.82;
  const placed: Placed[] = [];
  const radius: Record<string, number> = {};

  for (const z of zones) {
    const list = byZone.get(z.id) ?? [];
    const cx = (z.x / 100) * W;
    const cy = (z.y / 100) * H;
    const col = zoneColor(z, zi.get(z.id) ?? 0);
    list.forEach((n, k) => {
      const r = step * Math.sqrt(k + 0.35);
      const a = k * GOLDEN;
      placed.push({ node: n, x: clampX(cx + r * Math.cos(a)), y: clampY(cy + r * Math.sin(a)), zone: z.id, color: col });
    });
    radius[z.id] = list.length ? step * Math.sqrt(list.length + 0.35) + size * 0.5 : size * 0.6;
  }

  if (free) {
    // без зон — подсолнух на всё поле: облако растягивается до ~80% ширины/высоты,
    // чтобы несколько человек не слипались комком в центре пустой карты
    const n = away.length;
    const rx = Math.max(0, W / 2 - pad * 1.4);
    const ry = Math.max(0, H / 2 - pad * 1.4);
    const tight = step * Math.sqrt(n + 0.35); // радиус плотного облака
    const sx = Math.max(1, Math.min(4, rx / tight));
    const sy = Math.max(1, Math.min(4, ry / tight));
    away.forEach((node, k) => {
      const r = step * Math.sqrt(k + 0.35);
      const a = k * GOLDEN + 0.6;
      placed.push({ node, x: clampX(W / 2 + r * sx * Math.cos(a)), y: clampY(H / 2 + r * sy * Math.sin(a)), zone: null, color: ringColor(node.id) });
    });
  } else if (away.length) {
    // орбита по периметру, при нехватке места — внутренние кольца
    const small = size * 0.86;
    const inset0 = small * 0.62;
    let i = 0;
    for (let ring = 0; i < away.length && ring < 6; ring++) {
      const inset = inset0 + ring * small * 1.05;
      const w = W - 2 * inset;
      const h = H - 2 * inset;
      if (w <= 0 || h <= 0) break;
      const per = 2 * (w + h);
      const cap = Math.max(1, Math.floor(per / (small * 1.08)));
      const take = Math.min(cap, away.length - i);
      for (let j = 0; j < take; j++, i++) {
        const t = ((j + 0.5) / take) * per;
        let x: number, y: number;
        if (t < w) { x = inset + t; y = inset; }
        else if (t < w + h) { x = inset + w; y = inset + (t - w); }
        else if (t < 2 * w + h) { x = inset + w - (t - w - h); y = inset + h; }
        else { x = inset; y = inset + h - (t - 2 * w - h); }
        placed.push({ node: away[i], x, y, zone: null, color: ringColor(away[i].id) });
      }
    }
    // остаток (очень много людей) — в центр облаком
    for (let k = 0; i < away.length; i++, k++) {
      const r = step * Math.sqrt(k + 0.35);
      placed.push({ node: away[i], x: clampX(W / 2 + r * Math.cos(k * GOLDEN)), y: clampY(H / 2 + r * Math.sin(k * GOLDEN)), zone: null, color: ringColor(away[i].id) });
    }
  }
  return { placed, radius, free };
}

/** Плавная кривая между двумя точками: квадратичный Безье со смещением контрольной точки (стабильным по паре). */
export function edgePath(ax: number, ay: number, bx: number, by: number, key: string): string {
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const sign = hashStr(key) % 2 ? 1 : -1;
  const bend = Math.min(60, len * 0.18) * sign;
  return `M${ax.toFixed(1)} ${ay.toFixed(1)} Q${(mx - (dy / len) * bend).toFixed(1)} ${(my + (dx / len) * bend).toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
}

/** Стабильная подпись состояния без updated_at: чтобы не перерисовывать карту, если ничего не изменилось. */
export function mapSignature(d: MapData): string {
  return JSON.stringify([d.enabled, d.plan_url, d.show_matches, d.watermark, d.zones, d.nodes, d.edges]);
}

/** Сжатие плана: до 2000 px по длинной стороне, JPEG; сервер принимает до 2 МБ. */
export async function resizePlan(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Нужен файл-изображение");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Не удалось прочитать изображение"));
      el.src = url;
    });
    const w0 = img.naturalWidth || 2000;
    const h0 = img.naturalHeight || 1500;
    let max = 2000;
    let q = 0.85;
    for (let attempt = 0; attempt < 6; attempt++) {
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
      if ((data.length * 3) / 4 <= 1_800_000) return data;
      max = Math.round(max * 0.8);
      q = Math.max(0.6, q - 0.05);
    }
    throw new Error("Слишком тяжёлое изображение");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function makeZoneId(name: string, existing: string[]): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 16) || "zone";
  let id = base;
  let n = 2;
  while (existing.includes(id)) id = `${base}-${n++}`;
  return id;
}
