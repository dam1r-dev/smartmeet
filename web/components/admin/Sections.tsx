"use client";
/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, MAX_PHOTOS, addMaterial, deleteMaterial, deleteParticipant, deletePhoto, listCards, listMaterials, listPhotos, patchPhoto, photoSrc, uploadPhoto } from "@/lib/api";
import type { CardRow, Photo, Winner, CardDesign, CardFont, CardLayout, CardMaterial, EventConfig, FormField, Goal, Material, MaterialKind, Scenario, Theme } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import { useOrigin } from "@/lib/useOrigin";
import type { ProgramItem } from "@/lib/api";
import { MATERIAL_KINDS, MATERIAL_LABEL, MaterialIcon } from "@/components/MaterialIcon";
import {
  ACCENT_SWATCHES, ALL_GOALS, CARD_FONTS, CARD_FONT_LABEL, CARD_LAYOUTS, CARD_LAYOUT_LABEL, CARD_MATERIALS, CARD_MATERIAL_LABEL, CARD_MATERIAL_SWATCH,
  GOAL_SHORT, PRESETS, makeFieldId, newField, normalizeWeights, resizeCardImage, resizeGalleryPhoto, resizeImageToDataUrl, type PresetScenario,
} from "@/lib/config";

type Patch = (p: Partial<EventConfig>) => void;

const ic = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
export const Icons = {
  palette: <svg {...ic}><path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.6-2-.5-1.2.3-2.5 1.7-2.5H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10" cy="7.5" r="1" /><circle cx="14.5" cy="7.5" r="1" /></svg>,
  sliders: <svg {...ic}><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></svg>,
  target: <svg {...ic}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" /></svg>,
  list: <svg {...ic}><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6h.01M4 12h.01M4 18h.01" /></svg>,
  puzzle: <svg {...ic}><path d="M10 4a2 2 0 1 1 4 0v1h4v4h1a2 2 0 1 1 0 4h-1v4h-4v-1a2 2 0 1 0-4 0v1H6v-4H5a2 2 0 1 1 0-4h1V5h4V4Z" /></svg>,
  card: <svg {...ic}><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M7 10h4M7 14h2M15.5 9a3 3 0 0 1 0 6M18 7a6 6 0 0 1 0 10" /></svg>,
  trash: <svg {...ic}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>,
  download: <svg {...ic}><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" /></svg>,
  copy: <svg {...ic}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h8" /></svg>,
};

export function Card({ icon, title, hint, children }: { icon: React.ReactNode; title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-white/10 bg-white/[0.035] p-5 shadow-[0_1px_0_rgba(255,255,255,0.05)_inset] sm:p-6">
      <header className="mb-5 flex items-start gap-3">
        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#2f8cff]/15 text-[#7db6ff] ring-1 ring-[#2f8cff]/25">{icon}</span>
        <div>
          <h2 className="font-display text-lg font-semibold leading-tight">{title}</h2>
          <p className="mt-0.5 text-sm text-[#8d9ab8]">{hint}</p>
        </div>
      </header>
      <div className="space-y-5">{children}</div>
    </section>
  );
}

function Sub({ children }: { children: React.ReactNode }) {
  return <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-[#7d8bab]">{children}</div>;
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7db6ff] ${checked ? "bg-[#2f8cff]" : "bg-white/15"}`}
    >
      <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : ""}`} />
    </button>
  );
}

const inputCls =
  "w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-[15px] text-white outline-none transition placeholder:text-[#5d6a88] hover:border-white/20 focus:border-[#2f8cff] focus:ring-4 focus:ring-[#2f8cff]/15";
export { inputCls };

/* ---------- Оформление ---------- */
function ThemeMini({ theme, accent }: { theme: Theme; accent: string }) {
  const base = "relative h-24 w-full overflow-hidden rounded-xl";
  const vars = { "--a": accent } as React.CSSProperties;
  if (theme === "glass")
    return (
      <div className={base} style={{ ...vars, background: "#04060c" }} aria-hidden="true">
        <div className="absolute -left-3 -top-3 h-14 w-14 rounded-full blur-xl" style={{ background: "color-mix(in srgb, var(--a) 70%, transparent)" }} />
        <div className="absolute -bottom-4 right-0 h-14 w-14 rounded-full blur-xl" style={{ background: "color-mix(in oklab, var(--a) 50%, #8b5cff)", opacity: 0.6 }} />
        <div className="absolute inset-x-3 top-4 bottom-3 rounded-xl border border-white/20 bg-white/10 p-2 backdrop-blur-sm">
          <div className="flex items-center gap-1.5"><div className="h-4 w-4 rounded-md" style={{ background: "var(--a)" }} /><div className="h-1.5 w-8 rounded bg-white/50" /><div className="ml-auto h-4 w-4 rounded-full border-2" style={{ borderColor: "var(--a)" }} /></div>
          <div className="mt-2 h-1 rounded bg-white/25"><div className="h-1 w-3/4 rounded" style={{ background: "var(--a)" }} /></div>
          <div className="mt-1.5 h-1 rounded bg-white/25"><div className="h-1 w-1/2 rounded" style={{ background: "var(--a)" }} /></div>
        </div>
      </div>
    );
  if (theme === "badge")
    return (
      <div className={base} style={{ ...vars, background: "#03050a" }} aria-hidden="true">
        <div className="absolute left-1/2 top-0 h-5 w-2.5 -translate-x-1/2" style={{ background: "var(--a)" }} />
        <div className="absolute inset-x-5 top-5 bottom-2 rounded-lg p-px" style={{ background: "conic-gradient(var(--a), color-mix(in oklab, var(--a) 50%, #8b5cff), color-mix(in oklab, var(--a) 45%, #ff5ccf), var(--a))" }}>
          <div className="h-full rounded-[7px] bg-[#080c18] p-1.5">
            <div className="mx-auto h-1 w-4 rounded bg-black" />
            <div className="mt-1 flex items-end justify-between"><div className="h-4 w-4 rounded" style={{ background: "var(--a)" }} /><div className="h-3 w-5 rounded bg-white/70" /></div>
            <div className="mt-1.5 h-1 w-10 rounded bg-white/50" />
            <div className="mt-1 flex justify-between"><div className="h-1 w-6 rounded bg-white/20" /><div className="h-3 w-3 rounded-sm bg-white/80" /></div>
          </div>
        </div>
      </div>
    );
  return (
    <div className={base} style={{ ...vars, background: "#08090c" }} aria-hidden="true">
      <div className="absolute inset-x-3 top-3 bottom-0 overflow-hidden rounded-t-xl border border-white/10 bg-[#0e1015]">
        <div className="h-8" style={{ background: "radial-gradient(120% 140% at 80% 0%, var(--a), transparent 70%)" }} />
        <div className="-mt-2 ml-2 h-5 w-5 rounded-full border-2 border-[#0e1015] bg-white/20" />
        <div className="mx-2 mt-1 h-1.5 w-10 rounded bg-white/60" />
        <div className="mx-2 mt-1 h-1 w-14 rounded bg-white/20" />
        <div className="mx-2 mt-2 h-3 rounded bg-white/85" />
      </div>
    </div>
  );
}

const THEME_INFO: Record<Theme, [string, string]> = {
  glass: ["Стекло", "Матовое стекло и неон"],
  minimal: ["Минимал", "Строго, крупный шрифт"],
  badge: ["Бейдж", "Пропуск с QR и 3D"],
};

export function AppearanceSection({ cfg, patch }: { cfg: EventConfig; patch: Patch }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [logoErr, setLogoErr] = useState("");
  const [logoBusy, setLogoBusy] = useState(false);
  const isPreset = ACCENT_SWATCHES.includes(cfg.accent.toLowerCase());

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setLogoErr("");
    setLogoBusy(true);
    try {
      patch({ logo: await resizeImageToDataUrl(f) });
    } catch (err) {
      setLogoErr(err instanceof Error ? err.message : "Не удалось загрузить логотип");
    } finally {
      setLogoBusy(false);
    }
  }

  return (
    <Card icon={Icons.palette} title="Оформление" hint="Как участники увидят ленту: подпись, логотип, цвет и дизайн карточек.">
      <div>
        <label htmlFor="tagline" className="mb-1.5 flex justify-between text-sm text-[#c3cde2]">
          <span>Подпись под названием</span>
          <span className="text-xs text-[#6d7a99]">{(cfg.tagline ?? "").length}/140</span>
        </label>
        <input id="tagline" className={inputCls} maxLength={140} value={cfg.tagline ?? ""} placeholder="14 декабря · Алматы · Tech Hub" onChange={(e) => patch({ tagline: e.target.value || null })} />
      </div>

      <div>
        <Sub>Логотип</Sub>
        <div className="flex items-center gap-4">
          <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl border border-dashed border-white/20 bg-black/30 text-[#5d6a88]">
            {cfg.logo ? <img src={cfg.logo} alt="Логотип события" className="h-full w-full object-cover" /> : <span className="text-xs">нет</span>}
          </div>
          <div className="flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={onFile} tabIndex={-1} aria-label="Файл логотипа" />
            <button type="button" onClick={() => fileRef.current?.click()} disabled={logoBusy} className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium transition hover:border-white/30 hover:bg-white/10 disabled:opacity-50">
              {logoBusy ? "Обрабатываем…" : cfg.logo ? "Заменить" : "Загрузить логотип"}
            </button>
            {cfg.logo && (
              <button type="button" onClick={() => patch({ logo: null })} className="rounded-xl px-3 py-2 text-sm text-[#ff8a96] transition hover:bg-[#ff4d4f]/10">Удалить</button>
            )}
          </div>
        </div>
        <p className="mt-2 text-xs text-[#6d7a99]">PNG, JPG, WebP или SVG. Автоматически уменьшим до 256 px.</p>
        {logoErr && <p role="alert" className="mt-1 text-xs text-[#ff8a96]">{logoErr}</p>}
      </div>

      <div>
        <Sub>Акцентный цвет</Sub>
        <div className="flex flex-wrap items-center gap-2.5">
          {ACCENT_SWATCHES.map((c) => (
            <button
              key={c} type="button" aria-label={`Цвет ${c}`} aria-pressed={cfg.accent.toLowerCase() === c} onClick={() => patch({ accent: c })}
              className={`h-9 w-9 rounded-full transition hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${cfg.accent.toLowerCase() === c ? "ring-2 ring-white ring-offset-2 ring-offset-[#0b0e16]" : "ring-1 ring-white/20"}`}
              style={{ background: c, boxShadow: cfg.accent.toLowerCase() === c ? `0 0 18px ${c}` : undefined }}
            />
          ))}
          <label className={`relative grid h-9 w-9 cursor-pointer place-items-center overflow-hidden rounded-full transition hover:scale-110 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-white ${!isPreset ? "ring-2 ring-white ring-offset-2 ring-offset-[#0b0e16]" : "ring-1 ring-white/20"}`} style={{ background: isPreset ? "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" : cfg.accent }} title="Свой цвет">
            <span className="sr-only">Свой цвет</span>
            <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(cfg.accent) ? cfg.accent : "#2f8cff"} onChange={(e) => patch({ accent: e.target.value })} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          </label>
          <code className="ml-1 rounded-lg bg-black/30 px-2 py-1 text-xs text-[#9db2dd]">{cfg.accent.toLowerCase()}</code>
        </div>
      </div>

      <div>
        <Sub>Дизайн ленты</Sub>
        <div role="radiogroup" aria-label="Дизайн ленты" className="grid grid-cols-3 gap-3">
          {(Object.keys(THEME_INFO) as Theme[]).map((t) => (
            <button
              key={t} type="button" role="radio" aria-checked={cfg.theme === t} onClick={() => patch({ theme: t })}
              className={`rounded-2xl border p-2 text-left transition hover:border-white/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7db6ff] ${cfg.theme === t ? "border-[#2f8cff] bg-[#2f8cff]/10 shadow-[0_0_0_3px_rgba(47,140,255,0.15)]" : "border-white/10 bg-white/[0.02]"}`}
            >
              <ThemeMini theme={t} accent={cfg.accent} />
              <div className="px-1 pb-1 pt-2">
                <div className="text-sm font-semibold">{THEME_INFO[t][0]}</div>
                <div className="hidden text-[11px] leading-tight text-[#7d8bab] sm:block">{THEME_INFO[t][1]}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </Card>
  );
}


/* ---------- Дизайн карты ---------- */
const CARD_BASE_SWATCHES = ["#1b2a45", "#0d1b3a", "#2a1245", "#0f2f2a", "#3a1020", "#111318", "#e9edf5"];
const CARD_TEXT_SWATCHES = ["#ffffff", "#0b1020", "#ffe9a8", "#22e4ff", "#ffd6f0"];
const FONT_CSS: Record<CardFont, string> = {
  unbounded: "var(--font-unbounded)", rubik: "var(--font-rubik)", inter: "var(--font-inter)", mono: "var(--font-jbmono)", serif: "var(--font-playfair)",
};

function ColorPick({ label, value, swatches, onChange }: { label: string; value: string; swatches: string[]; onChange: (c: string) => void }) {
  const v = value.toLowerCase();
  const isPreset = swatches.includes(v);
  return (
    <div>
      <Sub>{label}</Sub>
      <div className="flex flex-wrap items-center gap-2">
        {swatches.map((c) => (
          <button
            key={c} type="button" aria-label={`${label} ${c}`} aria-pressed={v === c} onClick={() => onChange(c)}
            className={`h-8 w-8 rounded-full transition hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${v === c ? "ring-2 ring-white ring-offset-2 ring-offset-[#0b0e16]" : "ring-1 ring-white/20"}`}
            style={{ background: c }}
          />
        ))}
        <label className={`relative grid h-8 w-8 cursor-pointer place-items-center overflow-hidden rounded-full transition hover:scale-110 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-white ${!isPreset ? "ring-2 ring-white ring-offset-2 ring-offset-[#0b0e16]" : "ring-1 ring-white/20"}`} style={{ background: isPreset ? "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" : value }} title="Свой цвет">
          <span className="sr-only">Свой цвет: {label}</span>
          <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : "#1b2a45"} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
        </label>
        <code className="ml-1 rounded-lg bg-black/30 px-2 py-1 text-xs text-[#9db2dd]">{v}</code>
      </div>
    </div>
  );
}

function LayoutMini({ layout }: { layout: CardLayout }) {
  const line = "absolute rounded bg-white/70";
  return (
    <div className="relative aspect-[1.586/1] w-full overflow-hidden rounded-lg bg-gradient-to-br from-[#26375c] to-[#0e1628]" aria-hidden="true">
      {layout === "classic" && (
        <>
          <div className="absolute left-[8%] top-[10%] h-[22%] w-[14%] rounded bg-[#2f8cff]" />
          <div className={line} style={{ left: "8%", bottom: "30%", width: "55%", height: "9%" }} />
          <div className={`${line} opacity-50`} style={{ left: "8%", bottom: "16%", width: "35%", height: "5%" }} />
        </>
      )}
      {layout === "centered" && (
        <>
          <div className="absolute left-1/2 top-[12%] h-[22%] w-[14%] -translate-x-1/2 rounded bg-[#2f8cff]" />
          <div className={line} style={{ left: "22%", top: "50%", width: "56%", height: "9%" }} />
          <div className={`${line} opacity-50`} style={{ left: "32%", top: "68%", width: "36%", height: "5%" }} />
        </>
      )}
      {layout === "image" && (
        <div className="absolute inset-0 bg-gradient-to-br from-[#ff5fa2] via-[#b56cff] to-[#2f8cff] opacity-80">
          <div className="absolute left-[10%] top-[18%] h-[10%] w-[60%] rounded bg-white/80" />
          <div className="absolute left-[10%] top-[34%] h-[10%] w-[40%] rounded bg-white/80" />
        </div>
      )}
      {layout === "minimal" && (
        <>
          <div className="absolute left-1/2 top-[18%] h-[38%] w-[24%] -translate-x-1/2 rounded bg-[#2f8cff]" />
          <div className={line} style={{ left: "32%", top: "68%", width: "36%", height: "7%" }} />
        </>
      )}
    </div>
  );
}

export function CardDesignSection({ cfg, patch, eventName }: { cfg: EventConfig; patch: Patch; eventName: string }) {
  const d = cfg.card_design;
  const set = (p: Partial<CardDesign>) => patch({ card_design: { ...d, ...p } });
  const fileRef = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setErr("");
    setBusy(true);
    try {
      set({ image: await resizeCardImage(f) });
    } catch (x) {
      setErr(x instanceof Error ? x.message : "Не удалось загрузить фото");
    } finally {
      setBusy(false);
    }
  }

  const pick = (on: boolean) => `rounded-2xl border p-2 text-left transition hover:border-white/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7db6ff] ${on ? "border-[#2f8cff] bg-[#2f8cff]/10 shadow-[0_0_0_3px_rgba(47,140,255,0.15)]" : "border-white/10 bg-white/[0.02]"}`;

  return (
    <Card icon={Icons.card} title="Дизайн карты" hint="Лицевая сторона коллекционной NFC-карты участника. Оборот с именем и QR создаётся автоматически.">
      <div>
        <Sub>Материал</Sub>
        <div role="radiogroup" aria-label="Материал карты" className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
          {CARD_MATERIALS.map((m: CardMaterial) => (
            <button key={m} type="button" role="radio" aria-checked={d.material === m} onClick={() => set({ material: m })} className={pick(d.material === m)}>
              <div className="relative aspect-[1.586/1] w-full overflow-hidden rounded-lg ring-1 ring-white/15" style={{ background: CARD_MATERIAL_SWATCH[m] }} />
              <div className="px-0.5 pt-1.5 text-center text-xs font-medium">{CARD_MATERIAL_LABEL[m]}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <ColorPick label="Цвет карты" value={d.base} swatches={CARD_BASE_SWATCHES} onChange={(c) => set({ base: c })} />
        <ColorPick label="Цвет текста" value={d.text_color} swatches={CARD_TEXT_SWATCHES} onChange={(c) => set({ text_color: c })} />
      </div>

      <div>
        <Sub>Фото или обложка</Sub>
        <div className="flex items-center gap-4">
          <div className="grid h-16 w-24 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-white/20 bg-black/30 text-[#5d6a88]">
            {d.image ? <img src={d.image} alt="Фото на карте" className="h-full w-full object-cover" /> : <span className="text-xs">нет</span>}
          </div>
          <div className="flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={onFile} tabIndex={-1} aria-label="Файл фото для карты" />
            <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium transition hover:border-white/30 hover:bg-white/10 disabled:opacity-50">
              {busy ? "Обрабатываем…" : d.image ? "Заменить" : "Загрузить фото"}
            </button>
            {d.image && <button type="button" onClick={() => set({ image: null })} className="rounded-xl px-3 py-2 text-sm text-[#ff8a96] transition hover:bg-[#ff4d4f]/10">Удалить</button>}
          </div>
        </div>
        <p className="mt-2 text-xs text-[#6d7a99]">PNG, JPG или WebP. Уменьшим до 1024 px и сожмём.</p>
        {err && <p role="alert" className="mt-1 text-xs text-[#ff8a96]">{err}</p>}
        {d.image && (
          <div className="mt-3 flex items-center gap-3">
            <label htmlFor="cd-op" className="shrink-0 text-sm text-[#c3cde2]">Прозрачность фото</label>
            <input id="cd-op" type="range" min={0} max={100} value={Math.round(d.image_opacity * 100)} onChange={(e) => set({ image_opacity: Number(e.target.value) / 100 })} className="h-1.5 w-full max-w-[240px] cursor-pointer accent-[#2f8cff]" />
            <span className="w-10 text-right text-xs tabular-nums text-[#9db2dd]">{Math.round(d.image_opacity * 100)}%</span>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cd-title" className="mb-1.5 flex justify-between text-sm text-[#c3cde2]"><span>Заголовок</span><span className="text-xs text-[#6d7a99]">{(d.title ?? "").length}/40</span></label>
          <input id="cd-title" className={inputCls} maxLength={40} value={d.title ?? ""} placeholder={eventName || "Название события"} onChange={(e) => set({ title: e.target.value || null })} />
        </div>
        <div>
          <label htmlFor="cd-sub" className="mb-1.5 flex justify-between text-sm text-[#c3cde2]"><span>Подзаголовок</span><span className="text-xs text-[#6d7a99]">{(d.subtitle ?? "").length}/60</span></label>
          <input id="cd-sub" className={inputCls} maxLength={60} value={d.subtitle ?? ""} placeholder={cfg.tagline || "Подпись события"} onChange={(e) => set({ subtitle: e.target.value || null })} />
        </div>
      </div>

      <div>
        <Sub>Шрифт</Sub>
        <div role="radiogroup" aria-label="Шрифт заголовка" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {CARD_FONTS.map((f) => (
            <button key={f} type="button" role="radio" aria-checked={d.font === f} onClick={() => set({ font: f })} className={pick(d.font === f)}>
              <div className="truncate px-1 py-1 text-lg leading-tight" style={{ fontFamily: FONT_CSS[f], fontWeight: f === "unbounded" ? 700 : 600 }}>{(d.title || eventName || "Aa Яя").slice(0, 14)}</div>
              <div className="px-1 text-[11px] text-[#7d8bab]">{CARD_FONT_LABEL[f]}</div>
            </button>
          ))}
        </div>
      </div>

      <div>
        <Sub>Раскладка</Sub>
        <div role="radiogroup" aria-label="Раскладка лицевой стороны" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {CARD_LAYOUTS.map((l) => (
            <button key={l} type="button" role="radio" aria-checked={d.layout === l} onClick={() => set({ layout: l })} className={pick(d.layout === l)}>
              <LayoutMini layout={l} />
              <div className="px-0.5 pt-1.5 text-center text-xs font-medium">{CARD_LAYOUT_LABEL[l]}</div>
            </button>
          ))}
        </div>
        {d.layout === "image" && !d.image && <p className="mt-2 text-xs text-[#ffcf6b]">Загрузите картинку выше — без неё карта покажет только логотип.</p>}
        {d.layout === "image" && d.image && <p className="mt-2 text-xs text-[#6d7a99]">Картинка показывается целиком, без заголовка и логотипа поверх. Подойдёт готовый макет 1000×630 (пропорции банковской карты).</p>}
        {d.layout !== "image" && d.image && <p className="mt-2 text-xs text-[#6d7a99]">На картинке уже есть свой текст? Выберите «Своя картинка», чтобы надписи не накладывались.</p>}
      </div>
    </Card>
  );
}

/* ---------- Сценарий ---------- */
const WEIGHT_ROWS: [keyof EventConfig["weights"], string, string][] = [
  ["mutual", "Взаимная польза", "Кто кому нужен: «предлагаю» ↔ «ищу»"],
  ["interest", "Общие интересы", "Пересечение тем и увлечений"],
  ["goal", "Совпадение целей", "Одинаковые или дополняющие цели"],
];

function MiniWeights({ w }: { w: EventConfig["weights"] }) {
  const n = normalizeWeights(w);
  return (
    <div className="mt-3 space-y-1" aria-hidden="true">
      {(["mutual", "interest", "goal"] as const).map((k) => (
        <div key={k} className="flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded bg-white/10"><div className="h-full rounded bg-[#2f8cff]" style={{ width: `${n[k] * 100}%` }} /></div>
          <span className="w-7 text-right text-[10px] tabular-nums text-[#7d8bab]">{Math.round(n[k] * 100)}</span>
        </div>
      ))}
    </div>
  );
}

export function ScenarioSection({ cfg, patch }: { cfg: EventConfig; patch: Patch }) {
  const n = normalizeWeights(cfg.weights);
  const pick = (s: PresetScenario) => patch({ scenario: s, weights: { ...PRESETS[s].weights }, goals: [...PRESETS[s].goals] });
  return (
    <Card icon={Icons.sliders} title="Сценарий подбора" hint="Что важнее для рекомендаций. Выберите готовый сценарий или настройте веса вручную.">
      <div role="radiogroup" aria-label="Сценарий" className="grid grid-cols-2 gap-3">
        {(Object.keys(PRESETS) as PresetScenario[]).map((s) => (
          <button
            key={s} type="button" role="radio" aria-checked={cfg.scenario === s} onClick={() => pick(s)}
            className={`rounded-2xl border p-4 text-left transition hover:border-white/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7db6ff] ${cfg.scenario === s ? "border-[#2f8cff] bg-[#2f8cff]/10 shadow-[0_0_0_3px_rgba(47,140,255,0.15)]" : "border-white/10 bg-white/[0.02]"}`}
          >
            <div className="font-display font-semibold">{PRESETS[s].title}</div>
            <div className="text-xs text-[#8d9ab8]">{PRESETS[s].hint}</div>
            <MiniWeights w={PRESETS[s].weights} />
          </button>
        ))}
        <button
          type="button" role="radio" aria-checked={cfg.scenario === "custom"} onClick={() => patch({ scenario: "custom" as Scenario })}
          className={`rounded-2xl border p-4 text-left transition hover:border-white/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7db6ff] ${cfg.scenario === "custom" ? "border-[#2f8cff] bg-[#2f8cff]/10 shadow-[0_0_0_3px_rgba(47,140,255,0.15)]" : "border-white/10 bg-white/[0.02]"}`}
        >
          <div className="font-display font-semibold">Свои веса</div>
          <div className="text-xs text-[#8d9ab8]">Настроить вручную</div>
          <MiniWeights w={cfg.weights} />
        </button>
      </div>

      <div className="space-y-4 rounded-2xl border border-white/10 bg-black/20 p-4">
        {WEIGHT_ROWS.map(([k, label, hint]) => (
          <div key={k}>
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <label htmlFor={`w-${k}`} className="text-sm font-medium">{label}</label>
              <span className="font-display text-lg font-semibold tabular-nums text-[#7db6ff]">{Math.round(n[k] * 100)}%</span>
            </div>
            <input
              id={`w-${k}`} type="range" min={0} max={100} step={1} value={Math.round(cfg.weights[k] * 100)}
              onChange={(e) => patch({ scenario: "custom", weights: { ...cfg.weights, [k]: Number(e.target.value) / 100 } })}
              className="h-2 w-full cursor-pointer accent-[#2f8cff]"
              aria-valuetext={`${Math.round(n[k] * 100)}%`}
            />
            <p className="mt-0.5 text-xs text-[#6d7a99]">{hint}</p>
          </div>
        ))}
        <p className="text-xs text-[#6d7a99]">Веса автоматически приводятся к сумме 100%. Любое движение ползунка включает режим «Свои веса».</p>
      </div>
    </Card>
  );
}

/* ---------- Цели ---------- */
export function GoalsSection({ cfg, patch }: { cfg: EventConfig; patch: Patch }) {
  function toggle(g: Goal) {
    const has = cfg.goals.includes(g);
    if (has && cfg.goals.length === 1) return;
    patch({ goals: ALL_GOALS.filter((x) => (x === g ? !has : cfg.goals.includes(x))) });
  }
  return (
    <Card icon={Icons.target} title="Цели участников" hint="Какие цели можно выбрать при регистрации. Нужна хотя бы одна.">
      <div className="flex flex-wrap gap-2">
        {ALL_GOALS.map((g) => {
          const on = cfg.goals.includes(g);
          return (
            <button
              key={g} type="button" aria-pressed={on} onClick={() => toggle(g)}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7db6ff] ${on ? "border-[#2f8cff] bg-[#2f8cff]/15 text-white" : "border-white/10 bg-white/[0.02] text-[#8d9ab8] hover:border-white/25 hover:text-white"}`}
            >
              {on && <span className="mr-1.5 text-[#7db6ff]">✓</span>}
              {GOAL_SHORT[g]}
            </button>
          );
        })}
      </div>
    </Card>
  );
}

/* ---------- Анкета ---------- */
function TagInput({ value, onChange, label }: { value: string[]; onChange: (v: string[]) => void; label: string }) {
  const [text, setText] = useState("");
  function commit(raw: string) {
    const parts = raw.split(",").map((s) => s.trim().slice(0, 40)).filter(Boolean);
    if (!parts.length) return setText("");
    const next = [...value];
    for (const p of parts) if (next.length < 20 && !next.some((x) => x.toLowerCase() === p.toLowerCase())) next.push(p);
    onChange(next);
    setText("");
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-black/30 p-2 focus-within:border-[#2f8cff] focus-within:ring-4 focus-within:ring-[#2f8cff]/15">
      {value.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-full bg-[#2f8cff]/15 py-1 pl-3 pr-1.5 text-xs text-[#cfe3ff]">
          {t}
          <button type="button" aria-label={`Убрать вариант ${t}`} onClick={() => onChange(value.filter((x) => x !== t))} className="grid h-4 w-4 place-items-center rounded-full text-[#7db6ff] hover:bg-white/10">×</button>
        </span>
      ))}
      <input
        aria-label={label} value={text} placeholder={value.length ? "Ещё вариант…" : "Варианты через запятую или Enter"}
        className="min-w-[8rem] flex-1 bg-transparent px-1 py-1 text-sm text-white outline-none placeholder:text-[#5d6a88]"
        onChange={(e) => (e.target.value.includes(",") ? commit(e.target.value) : setText(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); commit(text); }
          else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={() => commit(text)}
      />
    </div>
  );
}

export function FieldsSection({ cfg, patch, lockedIds }: { cfg: EventConfig; patch: Patch; lockedIds: Set<string> }) {
  const fields = cfg.fields;
  const set = (i: number, p: Partial<FormField>) => patch({ fields: fields.map((f, j) => (j === i ? { ...f, ...p } : f)) });
  function setLabel(i: number, label: string) {
    const f = fields[i];
    const others = fields.filter((_, j) => j !== i).map((x) => x.id);
    const id = !lockedIds.has(f.id) && label.trim() ? makeFieldId(label, others) : f.id;
    set(i, { label, id });
  }
  function move(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= fields.length) return;
    const next = [...fields];
    [next[i], next[j]] = [next[j], next[i]];
    patch({ fields: next });
  }
  return (
    <Card icon={Icons.list} title="Анкета" hint="Свои вопросы к участникам. Ответы показываются на карточках рекомендаций.">
      {fields.length === 0 && <p className="rounded-2xl border border-dashed border-white/15 p-4 text-center text-sm text-[#7d8bab]">Пока нет своих вопросов. Например, «Трек хакатона» или «Стек технологий».</p>}
      <ul className="space-y-3">
        {fields.map((f, i) => (
          <li key={i} className="space-y-3 rounded-2xl border border-white/10 bg-black/20 p-4">
            <div className="flex items-center gap-2">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white/10 text-xs text-[#9db2dd]">{i + 1}</span>
              <input aria-label={`Вопрос ${i + 1}`} className={inputCls} maxLength={80} placeholder="Название вопроса" value={f.label} onChange={(e) => setLabel(i, e.target.value)} />
              <div className="flex shrink-0 gap-1">
                <button type="button" aria-label="Выше" disabled={i === 0} onClick={() => move(i, -1)} className="grid h-9 w-9 place-items-center rounded-lg text-[#9db2dd] transition hover:bg-white/10 disabled:opacity-30">↑</button>
                <button type="button" aria-label="Ниже" disabled={i === fields.length - 1} onClick={() => move(i, 1)} className="grid h-9 w-9 place-items-center rounded-lg text-[#9db2dd] transition hover:bg-white/10 disabled:opacity-30">↓</button>
                <button type="button" aria-label="Удалить вопрос" onClick={() => patch({ fields: fields.filter((_, j) => j !== i) })} className="grid h-9 w-9 place-items-center rounded-lg text-[#ff8a96] transition hover:bg-[#ff4d4f]/10">✕</button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div role="radiogroup" aria-label="Тип ответа" className="inline-flex rounded-xl border border-white/10 bg-black/30 p-0.5 text-sm">
                {(["text", "select"] as const).map((t) => (
                  <button key={t} type="button" role="radio" aria-checked={f.type === t} onClick={() => set(i, { type: t, options: t === "text" ? [] : f.options })} className={`rounded-lg px-3 py-1.5 transition ${f.type === t ? "bg-[#2f8cff] text-white" : "text-[#8d9ab8] hover:text-white"}`}>
                    {t === "text" ? "Текст" : "Список"}
                  </button>
                ))}
              </div>
              <label className="ml-auto flex items-center gap-2 text-sm text-[#c3cde2]">
                Обязательный
                <Switch checked={f.required} onChange={(v) => set(i, { required: v })} label={`Вопрос ${i + 1} обязательный`} />
              </label>
            </div>
            {f.type === "select" && <TagInput value={f.options} onChange={(options) => set(i, { options })} label={`Варианты ответа для вопроса ${i + 1}`} />}
            {f.type === "select" && (
              <label className="flex items-center gap-2 text-sm text-[#c3cde2]">
                <input type="checkbox" className="h-4 w-4 accent-[#2f8cff]" checked={f.allow_other !== false} onChange={(e) => set(i, { allow_other: e.target.checked })} />
                Разрешить свой вариант
              </label>
            )}
            <p className="text-[11px] text-[#566380]">id: <code>{f.id}</code></p>
          </li>
        ))}
      </ul>
      <button
        type="button" disabled={fields.length >= 8} onClick={() => patch({ fields: [...fields, newField(fields)] })}
        className="w-full rounded-2xl border border-dashed border-white/20 py-3 text-sm font-medium text-[#9db2dd] transition hover:border-[#2f8cff] hover:bg-[#2f8cff]/5 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
      >
        + Добавить вопрос <span className="text-[#566380]">({fields.length}/8)</span>
      </button>
    </Card>
  );
}

/* ---------- Модули ---------- */
const MODULES: { key: keyof EventConfig["modules"]; title: string; hint: string; soon?: boolean }[] = [
  { key: "badge", title: "Бейдж с QR", hint: "Персональный пропуск участника с QR-кодом" },
  { key: "materials", title: "Материалы после события", hint: "Слайды и записи для всех участников" },
  { key: "telegram", title: "Telegram-бот", hint: "Рекомендации и мэтчи прямо в мессенджере", soon: true },
  { key: "sponsor_report", title: "Отчёт для спонсоров", hint: "Охват, мэтчи и активность участников", soon: true },
  { key: "github", title: "Проверка навыков GitHub", hint: "Подтверждение стека по публичным репозиториям", soon: true },
];

export function ModulesSection({ cfg, patch }: { cfg: EventConfig; patch: Patch }) {
  return (
    <Card icon={Icons.puzzle} title="Модули" hint="Дополнительные возможности для участников и организаторов.">
      <ul className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-black/20">
        {MODULES.map((m) => (
          <li key={m.key} className="flex items-center gap-4 px-4 py-3.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm font-medium">
                {m.title}
                {m.soon && <span className="rounded-full bg-[#ffb020]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#ffc65c]">скоро</span>}
              </div>
              <div className="text-xs text-[#7d8bab]">{m.hint}</div>
            </div>
            <Switch checked={cfg.modules[m.key]} onChange={(v) => patch({ modules: { ...cfg.modules, [m.key]: v } })} label={m.title} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ---------- Карты и материалы ---------- */
const MAX_MATERIALS = 50;

function csvCell(v: string): string {
  // защита от формул в Excel + экранирование кавычек
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function CardsSection({ slug, cfg, patch, onAuthError }: { slug: string; cfg: EventConfig; patch: Patch; onAuthError: () => void }) {
  const [items, setItems] = useState<Material[] | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [kind, setKind] = useState<MaterialKind>("photo");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [errs, setErrs] = useState<{ title?: string; url?: string; form?: string }>({});
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [csvBusy, setCsvBusy] = useState(false);
  const [csvMsg, setCsvMsg] = useState("");

  const fail = useCallback((e: unknown, fallback: string): string => {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
      onAuthError();
      return "";
    }
    if (e instanceof ApiError && e.status === 422 && e.details.length) return e.details.join("; ");
    return e instanceof Error ? e.message : fallback;
  }, [onAuthError]);

  const reload = useCallback(() => {
    setLoadErr("");
    listMaterials(slug).then(setItems).catch((e) => setLoadErr(fail(e, "Не удалось загрузить материалы")));
  }, [slug, fail]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
  }, [reload]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const t = title.trim();
    const u = url.trim();
    const er: typeof errs = {};
    if (t.length < 1 || t.length > 120) er.title = "Название: от 1 до 120 символов";
    let ok = false;
    try { ok = new URL(u).protocol === "https:"; } catch {}
    if (!ok || u.length > 1000) er.url = "Нужна ссылка вида https://… (до 1000 символов)";
    if ((items?.length ?? 0) >= MAX_MATERIALS) er.form = `Не более ${MAX_MATERIALS} материалов на событие`;
    setErrs(er);
    if (Object.keys(er).length) return;
    setAdding(true);
    try {
      const m = await addMaterial(slug, { kind, title: t, url: u });
      setItems((prev) => [m, ...(prev ?? [])]);
      setTitle("");
      setUrl("");
    } catch (err) {
      setErrs({ form: fail(err, "Не удалось добавить материал") });
    } finally {
      setAdding(false);
    }
  }

  async function remove(m: Material) {
    if (!window.confirm(`Удалить «${m.title}»?`)) return;
    setDeleting(m.id);
    try {
      await deleteMaterial(slug, m.id);
      setItems((prev) => (prev ?? []).filter((x) => x.id !== m.id));
    } catch (err) {
      setErrs({ form: fail(err, "Не удалось удалить") });
    } finally {
      setDeleting(null);
    }
  }

  async function downloadCsv() {
    setCsvBusy(true);
    setCsvMsg("");
    try {
      const rows = await listCards(slug);
      const origin = window.location.origin;
      const lines = ["name,role,url", ...rows.map((r) => [r.name, r.role, `${origin}/c/${r.card_code}`].map(csvCell).join(","))];
      const blob = new Blob(["\uFEFF" + lines.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `smartmeet-cards-${slug}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      setCsvMsg(rows.length ? `Готово: ${rows.length} ссылок` : "Пока нет участников");
    } catch (err) {
      setCsvMsg(fail(err, "Не удалось выгрузить"));
    } finally {
      setCsvBusy(false);
    }
  }

  const cert = cfg.certificate;
  const finished = cfg.phase === "finished";

  return (
    <Card icon={Icons.card} title="Карты и материалы" hint="NFC-карты участников, материалы после события и именной сертификат.">
      <div>
        <Sub>Фаза события</Sub>
        <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-black/20 px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium">Событие завершено — открыть материалы и сертификаты</div>
            <div className="text-xs text-[#7d8bab]">
              {finished ? "Сейчас на страницах карт видны материалы и сертификаты." : "Сейчас карта показывает профиль и кнопку «Познакомиться»."} Сохраняется кнопкой «Сохранить».
            </div>
          </div>
          <Switch checked={finished} onChange={(v) => patch({ phase: v ? "finished" : "live" })} label="Событие завершено" />
        </div>
      </div>

      <div>
        <Sub>Сертификат</Sub>
        <div className="space-y-3 rounded-2xl border border-white/10 bg-black/20 p-4">
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">Выдавать именной сертификат</div>
              <div className="text-xs text-[#7d8bab]">Участник скачивает его в PDF со своей карты.</div>
            </div>
            <Switch checked={cert.enabled} onChange={(v) => patch({ certificate: { ...cert, enabled: v } })} label="Выдавать сертификат" />
          </div>
          <div className={`grid gap-3 sm:grid-cols-2 ${cert.enabled ? "" : "pointer-events-none opacity-45"}`}>
            <div>
              <label htmlFor="cert-title" className="mb-1.5 block text-sm text-[#c3cde2]">Заголовок</label>
              <input id="cert-title" className={inputCls} maxLength={80} value={cert.title} disabled={!cert.enabled} onChange={(e) => patch({ certificate: { ...cert, title: e.target.value } })} placeholder="Сертификат участника" />
            </div>
            <div>
              <label htmlFor="cert-signer" className="mb-1.5 block text-sm text-[#c3cde2]">Подпись</label>
              <input id="cert-signer" className={inputCls} maxLength={80} value={cert.signer} disabled={!cert.enabled} onChange={(e) => patch({ certificate: { ...cert, signer: e.target.value } })} placeholder="Оргкомитет" />
            </div>
          </div>
        </div>
      </div>

      <div>
        <Sub>Материалы события{items ? ` · ${items.length}/${MAX_MATERIALS}` : ""}</Sub>
        <p className="mb-3 text-xs text-[#7d8bab]">Добавьте ссылки на фото, видео и презентации (Google Drive, YouTube, альбом). Изменения применяются сразу, без кнопки «Сохранить».</p>

        <form onSubmit={add} noValidate className="space-y-3 rounded-2xl border border-white/10 bg-black/20 p-4">
          <div className="grid gap-3 sm:grid-cols-[150px_minmax(0,1fr)]">
            <div>
              <label htmlFor="m-kind" className="mb-1.5 block text-sm text-[#c3cde2]">Тип</label>
              <select id="m-kind" className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as MaterialKind)}>
                {MATERIAL_KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="m-title" className="mb-1.5 block text-sm text-[#c3cde2]">Название</label>
              <input id="m-title" className={inputCls} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Фотоальбом с главной сцены" aria-invalid={!!errs.title} />
              {errs.title && <p role="alert" className="mt-1.5 text-xs text-[#ff8a96]">{errs.title}</p>}
            </div>
          </div>
          <div>
            <label htmlFor="m-url" className="mb-1.5 block text-sm text-[#c3cde2]">Ссылка</label>
            <input id="m-url" type="url" inputMode="url" className={inputCls} maxLength={1000} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://drive.google.com/…" aria-invalid={!!errs.url} />
            {errs.url && <p role="alert" className="mt-1.5 text-xs text-[#ff8a96]">{errs.url}</p>}
          </div>
          {errs.form && <p role="alert" className="text-sm text-[#ff8a96]">{errs.form}</p>}
          <button type="submit" disabled={adding} className="rounded-xl bg-[#2f8cff] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(47,140,255,0.35)] transition hover:brightness-110 disabled:opacity-50">
            {adding ? "Добавляем…" : "Добавить материал"}
          </button>
        </form>

        <div className="mt-3">
          {loadErr && (
            <p role="alert" className="text-sm text-[#ff8a96]">
              {loadErr} <button type="button" onClick={reload} className="underline">Повторить</button>
            </p>
          )}
          {!loadErr && items === null && <p className="text-sm text-[#7d8bab]">Загружаем…</p>}
          {items && items.length === 0 && <p className="rounded-2xl border border-dashed border-white/15 px-4 py-5 text-center text-sm text-[#7d8bab]">Материалов пока нет.</p>}
          {items && items.length > 0 && (
            <ul className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-black/20">
              {items.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#2f8cff]/15 text-[#7db6ff] ring-1 ring-[#2f8cff]/25"><MaterialIcon kind={m.kind} size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{m.title}</div>
                    <div className="truncate text-xs text-[#7d8bab]">{MATERIAL_LABEL[m.kind]} · {m.url}</div>
                  </div>
                  <button
                    type="button" onClick={() => remove(m)} disabled={deleting === m.id} aria-label={`Удалить «${m.title}»`}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[#ff8a96] transition hover:bg-[#ff4d4f]/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7db6ff] disabled:opacity-40"
                  >
                    {Icons.trash}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div>
        <Sub>NFC-карты</Sub>
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-black/20 p-4">
          <div className="min-w-0 flex-1 basis-56">
            <div className="text-sm font-medium">Ссылки для записи на карты</div>
            <div className="text-xs text-[#7d8bab]">CSV: name, role, url. Откроется в Excel с кириллицей. Запишите ссылки на метки в приложении NFC Tools.</div>
          </div>
          <button type="button" onClick={downloadCsv} disabled={csvBusy} className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold transition hover:border-white/35 hover:bg-white/5 disabled:opacity-50">
            {Icons.download}{csvBusy ? "Готовим…" : "Скачать ссылки для NFC-карт (CSV)"}
          </button>
          {csvMsg && <p role="status" className="basis-full text-xs text-[#9db2dd]">{csvMsg}</p>}
        </div>
      </div>
    </Card>
  );
}

/* ---------- О событии (страница события по NFC) ---------- */
const MAX_PROGRAM = 40;

export function AboutSection({ slug, cfg, patch }: { slug: string; cfg: EventConfig; patch: Patch }) {
  const origin = useOrigin();
  const [copied, setCopied] = useState(false);
  const hubUrl = `${origin}/e/${slug}/hub`;
  const program = cfg.program;
  const setItem = (i: number, p: Partial<ProgramItem>) => patch({ program: program.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const orNull = (v: string) => (v.trim() ? v : null);

  async function copy() {
    if (await copyText(hubUrl)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <Card icon={Icons.list} title="О событии" hint="Дата, место и программа показываются на публичной странице события.">
      <div className="rounded-2xl border border-[#2f8cff]/25 bg-[#2f8cff]/5 p-4">
        <Sub>Ссылка для NFC-карт события</Sub>
        <div className="flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-lg bg-black/30 px-2.5 py-2 text-xs text-[#9db2dd]">{hubUrl}</code>
          <button type="button" onClick={copy} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs text-[#c3cde2] transition hover:border-white/30 hover:text-white">
            {Icons.copy}{copied ? "Скопировано" : "Копировать"}
          </button>
        </div>
        <p className="mt-2 text-xs text-[#7d8bab]">Эту ссылку запишите на NFC-карты события: по касанию откроется страница события, а не профиль участника.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="ev-date" className="mb-1.5 block text-sm text-[#c3cde2]">Дата и время</label>
          <input id="ev-date" className={inputCls} maxLength={80} placeholder="14 декабря 2026, 10:00–18:00" value={cfg.date_text ?? ""} onChange={(e) => patch({ date_text: orNull(e.target.value) })} />
        </div>
        <div>
          <label htmlFor="ev-place" className="mb-1.5 block text-sm text-[#c3cde2]">Место</label>
          <input id="ev-place" className={inputCls} maxLength={140} placeholder="Narxoz University, Алматы" value={cfg.place ?? ""} onChange={(e) => patch({ place: orNull(e.target.value) })} />
        </div>
      </div>

      <div>
        <label htmlFor="ev-isodate" className="mb-1.5 block text-sm text-[#c3cde2]">День события (для отметки «Сейчас» в программе)</label>
        <input id="ev-isodate" type="date" className={`${inputCls} sm:!w-56`} value={cfg.event_date ?? ""} onChange={(e) => patch({ event_date: orNull(e.target.value) })} />
        <p className="mt-1 text-xs text-[#7d8bab]">В этот день у пунктов программы со временем вида 10:30 подсвечивается текущий и следующий.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
        <div>
          <label htmlFor="ev-media" className="mb-1.5 block text-sm text-[#c3cde2]">Ссылка на диск с фото и видео (Google Drive, Яндекс Диск…)</label>
          <input id="ev-media" type="url" className={inputCls} maxLength={500} placeholder="https://drive.google.com/…" value={cfg.media_url ?? ""} onChange={(e) => patch({ media_url: orNull(e.target.value) })} />
        </div>
        <div>
          <label htmlFor="ev-media-label" className="mb-1.5 block text-sm text-[#c3cde2]">Текст кнопки</label>
          <input id="ev-media-label" className={inputCls} maxLength={60} placeholder="Все фото и видео" value={cfg.media_label ?? ""} onChange={(e) => patch({ media_label: orNull(e.target.value) })} />
        </div>
      </div>

      <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-black/20 px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">Показывать список участников</div>
          <div className="text-xs text-[#7d8bab]">Имя и роль участников видны всем, кто открыл страницу события. Контакты не показываются никогда.</div>
        </div>
        <Switch checked={cfg.modules.public_participants} onChange={(v) => patch({ modules: { ...cfg.modules, public_participants: v } })} label="Показывать список участников" />
      </div>

      <div>
        <Sub>Программа</Sub>
        {program.length === 0 && <p className="rounded-2xl border border-dashed border-white/15 p-4 text-center text-sm text-[#7d8bab]">Программа пуста, раздел на странице события скрыт.</p>}
        <ul className="space-y-3">
          {program.map((it, i) => (
            <li key={i} className="space-y-2 rounded-2xl border border-white/10 bg-black/20 p-3">
              <div className="flex items-center gap-2">
                <input aria-label={`Пункт ${i + 1}: время`} className={`${inputCls} !w-28 shrink-0`} maxLength={20} placeholder="10:00" value={it.time} onChange={(e) => setItem(i, { time: e.target.value })} />
                <input aria-label={`Пункт ${i + 1}: название`} className={inputCls} maxLength={140} placeholder="Название" value={it.title} onChange={(e) => setItem(i, { title: e.target.value })} />
                <div className="flex shrink-0 flex-col">
                  <button type="button" aria-label={`Поднять пункт ${i + 1} выше`} title="Выше" disabled={i === 0} onClick={() => { const next = [...program]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; patch({ program: next }); }} className="grid h-[18px] w-8 place-items-center rounded-md text-xs text-[#9db2dd] transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-25">▲</button>
                  <button type="button" aria-label={`Опустить пункт ${i + 1} ниже`} title="Ниже" disabled={i === program.length - 1} onClick={() => { const next = [...program]; [next[i], next[i + 1]] = [next[i + 1], next[i]]; patch({ program: next }); }} className="grid h-[18px] w-8 place-items-center rounded-md text-xs text-[#9db2dd] transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-25">▼</button>
                </div>
                <button type="button" aria-label={`Удалить пункт ${i + 1}`} onClick={() => patch({ program: program.filter((_, j) => j !== i) })} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[#ff8a96] transition hover:bg-[#ff4d4f]/10">✕</button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <input aria-label={`Пункт ${i + 1}: спикер`} className={inputCls} maxLength={80} placeholder="Спикер (необязательно)" value={it.speaker ?? ""} onChange={(e) => setItem(i, { speaker: orNull(e.target.value) })} />
                <input aria-label={`Пункт ${i + 1}: заметка`} className={inputCls} maxLength={200} placeholder="Заметка (необязательно)" value={it.note ?? ""} onChange={(e) => setItem(i, { note: orNull(e.target.value) })} />
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button" disabled={program.length >= MAX_PROGRAM} onClick={() => patch({ program: [...program, { time: "", title: "", speaker: null, note: null }] })}
          className="mt-3 w-full rounded-2xl border border-dashed border-white/20 py-3 text-sm font-medium text-[#9db2dd] transition hover:border-[#2f8cff] hover:bg-[#2f8cff]/5 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          + Добавить пункт <span className="text-[#566380]">({program.length}/{MAX_PROGRAM})</span>
        </button>
      </div>
    </Card>
  );
}


/* ---------- Галерея (фото на странице события) ---------- */
export function GallerySection({ slug, onAuthError }: { slug: string; onAuthError: () => void }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const captionTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const fail = useCallback((e: unknown) => {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) onAuthError();
    else setError(e instanceof Error ? e.message : "Ошибка");
  }, [onAuthError]);

  useEffect(() => {
    let alive = true;
    listPhotos(slug).then((l) => alive && setPhotos(l)).catch(fail).finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [slug, fail]);

  async function onFiles(files: FileList | null) {
    if (!files || !files.length) return;
    setError("");
    setBusy(true);
    const list = Array.from(files);
    let count = photos.length;
    try {
      for (const f of list) {
        if (count >= MAX_PHOTOS) { setError(`Достигнут лимит: ${MAX_PHOTOS} фото. Остальные файлы пропущены.`); break; }
        try {
          const r = await resizeGalleryPhoto(f);
          const ph = await uploadPhoto(slug, r);
          setPhotos((p) => [...p, ph]);
          count++;
        } catch (e) {
          if (e instanceof ApiError && (e.status === 401 || e.status === 403)) throw e;
          setError(e instanceof Error ? e.message : "Не удалось загрузить фото");
        }
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function remove(id: string) {
    setError("");
    try {
      await deletePhoto(slug, id);
      setPhotos((p) => p.filter((x) => x.id !== id));
    } catch (e) { fail(e); }
  }

  async function move(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= photos.length) return;
    setError("");
    const prev = photos;
    const next = [...photos];
    [next[i], next[j]] = [next[j], next[i]];
    setPhotos(next);
    try { await patchPhoto(slug, photos[i].id, { position: j }); } catch (e) { setPhotos(prev); fail(e); }
  }

  function setCaption(id: string, v: string) {
    setPhotos((p) => p.map((x) => (x.id === id ? { ...x, caption: v } : x)));
    clearTimeout(captionTimers.current[id]);
    // подпись сохраняется сама, через паузу после ввода
    captionTimers.current[id] = setTimeout(() => { patchPhoto(slug, id, { caption: v.trim() || null }).catch(fail); }, 700);
  }

  useEffect(() => {
    const t = captionTimers.current;
    return () => Object.values(t).forEach(clearTimeout);
  }, []);

  return (
    <Card icon={Icons.card} title="Галерея" hint="Лучшие фото мероприятия: показываются на странице события сразу под шапкой. Загрузка применяется сразу, без кнопки «Сохранить».">
      <div className="flex flex-wrap items-center gap-3">
        <input ref={fileRef} id="gal-files" type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => onFiles(e.target.files)} />
        <label htmlFor="gal-files" className={`inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#2f8cff] px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 ${busy || photos.length >= MAX_PHOTOS ? "pointer-events-none opacity-50" : ""}`}>
          {busy ? "Загружаем…" : "+ Загрузить фото"}
        </label>
        <span className="text-sm text-[#8d9ab8]">{photos.length} из {MAX_PHOTOS} · фото сжимаются до 1600 px автоматически</span>
      </div>
      {error && <p role="alert" className="text-sm text-[#ff8a96]">{error}</p>}
      {loading ? (
        <p className="text-sm text-[#7d8bab]">Загружаем…</p>
      ) : photos.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/15 p-4 text-center text-sm text-[#7d8bab]">Фото пока нет, раздел на странице события скрыт.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {photos.map((ph, i) => (
            <li key={ph.id} className="space-y-2 rounded-2xl border border-white/10 bg-black/20 p-2">
              <div className="relative overflow-hidden rounded-xl">
                <img src={photoSrc(ph.url)} alt={ph.caption || `Фото ${i + 1}`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                {i === 0 && <span className="absolute left-1.5 top-1.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider">Главное</span>}
              </div>
              <input aria-label={`Подпись к фото ${i + 1}`} className={`${inputCls} !py-1.5 !text-sm`} maxLength={140} placeholder="Подпись" value={ph.caption ?? ""} onChange={(e) => setCaption(ph.id, e.target.value)} />
              <div className="flex items-center justify-between gap-1">
                <div className="flex gap-1">
                  <button type="button" aria-label={`Фото ${i + 1}: сдвинуть влево`} disabled={i === 0} onClick={() => move(i, -1)} className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-sm transition hover:bg-white/5 disabled:opacity-30">←</button>
                  <button type="button" aria-label={`Фото ${i + 1}: сдвинуть вправо`} disabled={i === photos.length - 1} onClick={() => move(i, 1)} className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-sm transition hover:bg-white/5 disabled:opacity-30">→</button>
                </div>
                <button type="button" aria-label={`Удалить фото ${i + 1}`} onClick={() => remove(ph.id)} className="grid h-8 w-8 place-items-center rounded-lg text-[#ff8a96] transition hover:bg-[#ff4d4f]/10">{Icons.trash}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ---------- Победители ---------- */
const PLACE_LABEL: Record<1 | 2 | 3, string> = { 1: "🥇 1 место", 2: "🥈 2 место", 3: "🥉 3 место" };

export function WinnersSection({ cfg, patch }: { cfg: EventConfig; patch: Patch }) {
  const winners = cfg.winners;
  const orNull = (v: string) => (v.trim() ? v : null);
  const setW = (i: number, p: Partial<Winner>) => patch({ winners: winners.map((w, j) => (j === i ? { ...w, ...p } : w)) });
  const freePlace = ([1, 2, 3] as const).find((p) => !winners.some((w) => w.place === p));
  return (
    <Card icon={Icons.target} title="Победители" hint="Оставьте пустым, если победителей нет — блок не появится.">
      <ul className="space-y-3">
        {winners.map((w, i) => (
          <li key={i} className="space-y-2 rounded-2xl border border-white/10 bg-black/20 p-3">
            <div className="flex items-center gap-2">
              <select aria-label={`Победитель ${i + 1}: место`} className={`${inputCls} !w-36 shrink-0`} value={w.place} onChange={(e) => setW(i, { place: Number(e.target.value) as 1 | 2 | 3 })}>
                {([1, 2, 3] as const).map((p) => (
                  <option key={p} value={p} disabled={p !== w.place && winners.some((x) => x.place === p)}>{PLACE_LABEL[p]}</option>
                ))}
              </select>
              <input aria-label={`Победитель ${i + 1}: команда`} className={inputCls} maxLength={80} placeholder="Команда" value={w.team} onChange={(e) => setW(i, { team: e.target.value })} />
              <button type="button" aria-label={`Удалить победителя ${i + 1}`} onClick={() => patch({ winners: winners.filter((_, j) => j !== i) })} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[#ff8a96] transition hover:bg-[#ff4d4f]/10">✕</button>
            </div>
            <input aria-label={`Победитель ${i + 1}: проект`} className={inputCls} maxLength={140} placeholder="Проект (необязательно)" value={w.project ?? ""} onChange={(e) => setW(i, { project: orNull(e.target.value) })} />
            <div className="grid gap-2 sm:grid-cols-2">
              <input aria-label={`Победитель ${i + 1}: участники`} className={inputCls} maxLength={200} placeholder="Участники (необязательно)" value={w.members ?? ""} onChange={(e) => setW(i, { members: orNull(e.target.value) })} />
              <input aria-label={`Победитель ${i + 1}: приз`} className={inputCls} maxLength={80} placeholder="Приз (необязательно)" value={w.prize ?? ""} onChange={(e) => setW(i, { prize: orNull(e.target.value) })} />
            </div>
          </li>
        ))}
      </ul>
      <button
        type="button" disabled={freePlace === undefined} onClick={() => freePlace && patch({ winners: [...winners, { place: freePlace, team: "", project: null, members: null, prize: null }] })}
        className="w-full rounded-2xl border border-dashed border-white/20 py-3 text-sm font-medium text-[#9db2dd] transition hover:border-[#2f8cff] hover:bg-[#2f8cff]/5 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
      >
        + Добавить победителя <span className="text-[#566380]">({winners.length}/3)</span>
      </button>
    </Card>
  );
}


/** Модерация: список участников с удалением анкеты (необратимо). */
export function ParticipantsSection({ slug, onAuthError }: { slug: string; onAuthError: () => void }) {
  const [rows, setRows] = useState<CardRow[] | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const fail = useCallback((e: unknown, fallback: string) => {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) { onAuthError(); return ""; }
    return e instanceof Error ? e.message : fallback;
  }, [onAuthError]);

  const reload = useCallback(() => {
    listCards(slug).then((r) => { setRows(r); setErr(""); }).catch((e) => setErr(fail(e, "Не удалось загрузить участников")));
  }, [slug, fail]);

  useEffect(() => {
    reload();
  }, [reload]);

  async function remove(r: CardRow) {
    if (!window.confirm(`Удалить анкету ${r.name}? Это действие нельзя отменить.`)) return;
    setBusy(r.participant_id);
    try {
      await deleteParticipant(slug, r.participant_id);
      reload();
    } catch (e) {
      setErr(fail(e, "Не удалось удалить"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card icon={Icons.list} title="Участники" hint="Модерация: удалите анкету, если она нарушает правила. Лайки и мэтчи участника тоже удалятся.">
      {err && <p role="alert" className="text-sm text-[#ff8a96]">{err}</p>}
      {rows && rows.length === 0 && <p className="text-sm text-[#7d8bab]">Пока нет участников.</p>}
      {rows && rows.length > 0 && (
        <ul className="max-h-80 divide-y divide-white/10 overflow-y-auto rounded-2xl border border-white/10 bg-black/20">
          {rows.map((r) => (
            <li key={r.participant_id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{r.name}</div>
                {r.role && <div className="truncate text-xs text-[#7d8bab]">{r.role}</div>}
              </div>
              <button type="button" onClick={() => remove(r)} disabled={busy === r.participant_id}
                className="shrink-0 rounded-lg border border-[#7A1E2E] px-3 py-1.5 text-xs text-[#ff9aa8] transition hover:bg-[#2A0E16] disabled:opacity-50">
                {busy === r.participant_id ? "Удаляем…" : "Удалить"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
