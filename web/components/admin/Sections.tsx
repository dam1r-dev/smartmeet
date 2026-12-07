"use client";
/* eslint-disable @next/next/no-img-element */
import { useRef, useState } from "react";
import type { EventConfig, FormField, Goal, Scenario, Theme } from "@/lib/api";
import {
  ACCENT_SWATCHES, ALL_GOALS, GOAL_SHORT, PRESETS, makeFieldId, newField, normalizeWeights, resizeImageToDataUrl, type PresetScenario,
} from "@/lib/config";

type Patch = (p: Partial<EventConfig>) => void;

const ic = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
export const Icons = {
  palette: <svg {...ic}><path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.6-2-.5-1.2.3-2.5 1.7-2.5H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10" cy="7.5" r="1" /><circle cx="14.5" cy="7.5" r="1" /></svg>,
  sliders: <svg {...ic}><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></svg>,
  target: <svg {...ic}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" /></svg>,
  list: <svg {...ic}><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6h.01M4 12h.01M4 18h.01" /></svg>,
  puzzle: <svg {...ic}><path d="M10 4a2 2 0 1 1 4 0v1h4v4h1a2 2 0 1 1 0 4h-1v4h-4v-1a2 2 0 1 0-4 0v1H6v-4H5a2 2 0 1 1 0-4h1V5h4V4Z" /></svg>,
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
