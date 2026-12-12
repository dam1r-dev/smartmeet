"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { ApiError, listPhotos, photoSrc, type EventConfig, type FaqItem, type HubBlock, type HubStyle, type PartnerItem, type Photo } from "@/lib/api";
import { ALL_BLOCK_TYPES, BLOCK_META, DEFAULT_HUB_STYLE, HUB_PRESETS, MAX_HUB_BLOCKS, defaultBlocks, isBuiltin, newBlock } from "@/lib/hub";
import { Card, Icons, Switch, inputCls } from "@/components/admin/Sections";

type Patch = (p: Partial<EventConfig>) => void;

const label = "mb-1.5 block text-sm text-[#c3cde2]";
const iconBtn = "grid h-8 w-8 shrink-0 place-items-center rounded-lg text-sm text-[#9db2dd] transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent";
const orNull = (v: string) => (v.trim() ? v : null);

/* ---------- выбор фото из галереи ---------- */
function PhotoPick({ photos, value, onChange }: { photos: Photo[]; value: string | null | undefined; onChange: (id: string | null) => void }) {
  if (!photos.length) return <p className="text-xs text-[#7d8bab]">В галерее пока нет фото. Загрузите их в разделе «Галерея» (и сохраните страницу), либо вставьте ссылку.</p>;
  return (
    <ul className="flex flex-wrap gap-2" style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {photos.map((ph) => (
        <li key={ph.id}>
          <button
            type="button" aria-pressed={value === ph.id} aria-label={ph.caption ? `Фото: ${ph.caption}` : "Фото из галереи"} onClick={() => onChange(value === ph.id ? null : ph.id)}
            className={`block h-14 w-14 overflow-hidden rounded-lg transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${value === ph.id ? "ring-2 ring-[#2f8cff] ring-offset-2 ring-offset-[#0b0e16]" : "ring-1 ring-white/15 hover:ring-white/40"}`}
          >
            <img src={photoSrc(ph.url)} alt="" className="h-full w-full object-cover" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/* ---------- редактор полей блока ---------- */
function BlockEditor({ b, onChange, photos, id }: { b: HubBlock; onChange: (b: HubBlock) => void; photos: Photo[]; id: string }) {
  const set = (p: Record<string, unknown>) => onChange({ ...b, ...p } as HubBlock);
  const titleField = (
    <div>
      <label htmlFor={`${id}-title`} className={label}>Заголовок раздела (необязательно)</label>
      <input id={`${id}-title`} className={inputCls} maxLength={80} placeholder={isBuiltin(b.type) ? "Оставьте пустым — стандартный" : "Без заголовка"} value={b.title ?? ""} onChange={(e) => set({ title: orNull(e.target.value) })} />
    </div>
  );
  switch (b.type) {
    case "text":
      return (
        <div className="space-y-3">
          {titleField}
          <div>
            <label htmlFor={`${id}-body`} className={label}>Текст (абзацы разделяйте пустой строкой)</label>
            <textarea id={`${id}-body`} rows={5} maxLength={4000} className={inputCls} value={b.body} onChange={(e) => set({ body: e.target.value })} />
            <p className="mt-1 text-right text-xs text-[#566380]">{b.body.length}/4000</p>
          </div>
          <div className="flex gap-2" role="group" aria-label="Выравнивание">
            {(["left", "center"] as const).map((a) => (
              <button key={a} type="button" aria-pressed={(b.align ?? "left") === a} onClick={() => set({ align: a })} className={`rounded-lg border px-3 py-1.5 text-sm transition ${(b.align ?? "left") === a ? "border-[#2f8cff] bg-[#2f8cff]/15 text-white" : "border-white/10 text-[#9db2dd] hover:border-white/30"}`}>
                {a === "left" ? "По левому краю" : "По центру"}
              </button>
            ))}
          </div>
        </div>
      );
    case "video":
      return (
        <div className="space-y-3">
          {titleField}
          <div>
            <label htmlFor={`${id}-url`} className={label}>Ссылка на видео (YouTube, Vimeo или .mp4)</label>
            <input id={`${id}-url`} type="url" maxLength={500} className={inputCls} placeholder="https://www.youtube.com/watch?v=…" value={b.url} onChange={(e) => set({ url: e.target.value })} />
          </div>
          <div>
            <label htmlFor={`${id}-cap`} className={label}>Подпись</label>
            <input id={`${id}-cap`} className={inputCls} maxLength={140} value={b.caption ?? ""} onChange={(e) => set({ caption: orNull(e.target.value) })} />
          </div>
        </div>
      );
    case "image":
      return (
        <div className="space-y-3">
          {titleField}
          <div>
            <span className={label}>Фото из галереи</span>
            <PhotoPick photos={photos} value={b.photo_id} onChange={(pid) => set({ photo_id: pid, url: pid ? null : b.url })} />
          </div>
          <div>
            <label htmlFor={`${id}-url`} className={label}>…или ссылка на картинку (https)</label>
            <input id={`${id}-url`} type="url" maxLength={500} className={inputCls} placeholder="https://…/image.jpg" value={b.url ?? ""} onChange={(e) => set({ url: orNull(e.target.value), photo_id: e.target.value.trim() ? null : b.photo_id })} />
          </div>
          <div>
            <label htmlFor={`${id}-cap`} className={label}>Подпись</label>
            <input id={`${id}-cap`} className={inputCls} maxLength={140} value={b.caption ?? ""} onChange={(e) => set({ caption: orNull(e.target.value) })} />
          </div>
        </div>
      );
    case "button":
      return (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-label`} className={label}>Текст кнопки</label>
              <input id={`${id}-label`} className={inputCls} maxLength={40} value={b.label} onChange={(e) => set({ label: e.target.value })} />
            </div>
            <div>
              <label htmlFor={`${id}-url`} className={label}>Ссылка (https)</label>
              <input id={`${id}-url`} type="url" maxLength={500} className={inputCls} placeholder="https://…" value={b.url} onChange={(e) => set({ url: e.target.value })} />
            </div>
          </div>
          <div className="flex gap-2" role="group" aria-label="Стиль кнопки">
            {(["primary", "ghost"] as const).map((st) => (
              <button key={st} type="button" aria-pressed={(b.style ?? "primary") === st} onClick={() => set({ style: st })} className={`rounded-lg border px-3 py-1.5 text-sm transition ${(b.style ?? "primary") === st ? "border-[#2f8cff] bg-[#2f8cff]/15 text-white" : "border-white/10 text-[#9db2dd] hover:border-white/30"}`}>
                {st === "primary" ? "Яркая" : "Контурная"}
              </button>
            ))}
          </div>
        </div>
      );
    case "countdown":
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-t`} className={label}>Дата и время старта</label>
            <input id={`${id}-t`} type="datetime-local" className={inputCls} value={b.target} onChange={(e) => set({ target: e.target.value })} />
          </div>
          <div>
            <label htmlFor={`${id}-l`} className={label}>Подпись</label>
            <input id={`${id}-l`} className={inputCls} maxLength={60} placeholder="До начала" value={b.label ?? ""} onChange={(e) => set({ label: orNull(e.target.value) })} />
          </div>
        </div>
      );
    case "faq": {
      const setItem = (i: number, p: Partial<FaqItem>) => set({ items: b.items.map((x, j) => (j === i ? { ...x, ...p } : x)) });
      return (
        <div className="space-y-3">
          {titleField}
          <ul className="space-y-2">
            {b.items.map((it, i) => (
              <li key={i} className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-2.5">
                <div className="flex items-center gap-2">
                  <input aria-label={`Вопрос ${i + 1}`} className={inputCls} maxLength={140} placeholder="Вопрос" value={it.q} onChange={(e) => setItem(i, { q: e.target.value })} />
                  <button type="button" aria-label={`Удалить вопрос ${i + 1}`} onClick={() => set({ items: b.items.filter((_, j) => j !== i) })} className={`${iconBtn} !text-[#ff8a96]`}>✕</button>
                </div>
                <textarea aria-label={`Ответ ${i + 1}`} rows={2} maxLength={1000} className={inputCls} placeholder="Ответ" value={it.a} onChange={(e) => setItem(i, { a: e.target.value })} />
              </li>
            ))}
          </ul>
          <button type="button" disabled={b.items.length >= 20} onClick={() => set({ items: [...b.items, { q: "", a: "" }] })} className="w-full rounded-xl border border-dashed border-white/20 py-2 text-sm text-[#9db2dd] transition hover:border-[#2f8cff] hover:text-white disabled:opacity-40">
            + Вопрос <span className="text-[#566380]">({b.items.length}/20)</span>
          </button>
        </div>
      );
    }
    case "partners": {
      const setItem = (i: number, p: Partial<PartnerItem>) => set({ items: b.items.map((x, j) => (j === i ? { ...x, ...p } : x)) });
      return (
        <div className="space-y-3">
          {titleField}
          <ul className="space-y-2">
            {b.items.map((it, i) => (
              <li key={i} className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-2.5">
                <div className="flex items-center gap-2">
                  <input aria-label={`Партнёр ${i + 1}: название`} className={inputCls} maxLength={60} placeholder="Название" value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} />
                  <button type="button" aria-label={`Удалить партнёра ${i + 1}`} onClick={() => set({ items: b.items.filter((_, j) => j !== i) })} className={`${iconBtn} !text-[#ff8a96]`}>✕</button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input aria-label={`Партнёр ${i + 1}: ссылка на логотип`} type="url" className={inputCls} maxLength={500} placeholder="Логотип: https://… (необязательно)" value={it.logo_url ?? ""} onChange={(e) => setItem(i, { logo_url: orNull(e.target.value), photo_id: e.target.value.trim() ? null : it.photo_id })} />
                  <input aria-label={`Партнёр ${i + 1}: ссылка на сайт`} type="url" className={inputCls} maxLength={500} placeholder="Сайт: https://… (необязательно)" value={it.url ?? ""} onChange={(e) => setItem(i, { url: orNull(e.target.value) })} />
                </div>
                {photos.length > 0 && !it.logo_url && (
                  <div>
                    <span className="mb-1 block text-xs text-[#7d8bab]">Логотип из галереи</span>
                    <PhotoPick photos={photos} value={it.photo_id} onChange={(pid) => setItem(i, { photo_id: pid })} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          <button type="button" disabled={b.items.length >= 24} onClick={() => set({ items: [...b.items, { name: "", logo_url: null, photo_id: null, url: null }] })} className="w-full rounded-xl border border-dashed border-white/20 py-2 text-sm text-[#9db2dd] transition hover:border-[#2f8cff] hover:text-white disabled:opacity-40">
            + Партнёр <span className="text-[#566380]">({b.items.length}/24)</span>
          </button>
        </div>
      );
    }
    default:
      return (
        <div className="space-y-3">
          {titleField}
          <p className="text-xs text-[#7d8bab]">{BLOCK_META[b.type].hint}. Содержимое редактируется в соответствующем разделе кабинета.</p>
        </div>
      );
  }
}

function summary(b: HubBlock): string {
  switch (b.type) {
    case "text": return b.title || b.body.slice(0, 50);
    case "video": return b.title || b.url;
    case "button": return b.label;
    case "countdown": return b.target.replace("T", " ");
    case "faq": return `${b.items.length} вопр.`;
    case "partners": return `${b.items.length} парт.`;
    case "image": return b.title || b.caption || (b.photo_id ? "из галереи" : b.url ?? "");
    default: return b.title ?? "";
  }
}

/* ---------- конструктор страницы ---------- */
export function HubBuilderSection({ slug, cfg, patch, onAuthError }: { slug: string; cfg: EventConfig; patch: Patch; onAuthError: () => void }) {
  const blocks = cfg.hub_blocks;
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);

  useEffect(() => {
    let alive = true;
    listPhotos(slug).then((l) => alive && setPhotos(l)).catch((e) => { if (e instanceof ApiError && (e.status === 401 || e.status === 403)) onAuthError(); });
    return () => { alive = false; };
  }, [slug, onAuthError, open]);

  const set = (next: HubBlock[]) => patch({ hub_blocks: next });
  const move = (i: number, d: -1 | 1) => {
    if (!blocks) return;
    const j = i + d;
    if (j < 0 || j >= blocks.length) return;
    const n = [...blocks];
    [n[i], n[j]] = [n[j], n[i]];
    set(n);
  };
  const present = new Set((blocks ?? []).map((b) => b.type));

  return (
    <Card icon={Icons.puzzle} title="Конструктор страницы" hint="Добавляйте, переставляйте и скрывайте блоки публичной страницы события.">
      {blocks === null ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-white/15 p-5 text-center">
          <p className="text-sm text-[#9db2dd]">Сейчас страница собирается автоматически: шапка, галерея, программа, победители, материалы и участники.</p>
          <button type="button" onClick={() => set(defaultBlocks(cfg.phase))} className="rounded-xl bg-[#2f8cff] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_30px_rgba(47,140,255,0.35)] transition hover:brightness-110">Настроить блоки</button>
        </div>
      ) : (
        <>
          {blocks.length === 0 && <p className="rounded-2xl border border-dashed border-white/15 p-4 text-center text-sm text-[#7d8bab]">Страница пуста. Добавьте блоки.</p>}
          <ul className="space-y-2">
            {blocks.map((b, i) => {
              const meta = BLOCK_META[b.type];
              const isOpen = open === b.id;
              const sum = summary(b);
              return (
                <li key={b.id} className={`rounded-2xl border bg-black/20 transition ${isOpen ? "border-[#2f8cff]/40" : "border-white/10"} ${b.hidden ? "opacity-60" : ""}`}>
                  <div className="flex items-center gap-1 p-1.5">
                    <button type="button" aria-expanded={isOpen} aria-controls={`blk-${b.id}`} onClick={() => setOpen(isOpen ? null : b.id)} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-white/5">
                      <span aria-hidden="true" className="text-lg">{meta.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{meta.label}{b.hidden && <span className="ml-2 text-xs font-normal text-[#ffc65c]">скрыт</span>}</span>
                        {sum && <span className="block truncate text-xs text-[#7d8bab]">{sum}</span>}
                      </span>
                      <span aria-hidden="true" className={`text-[#7d8bab] transition ${isOpen ? "rotate-180" : ""}`}>⌄</span>
                    </button>
                    <button type="button" aria-label={`Блок «${meta.label}»: выше`} disabled={i === 0} onClick={() => move(i, -1)} className={iconBtn}>↑</button>
                    <button type="button" aria-label={`Блок «${meta.label}»: ниже`} disabled={i === blocks.length - 1} onClick={() => move(i, 1)} className={iconBtn}>↓</button>
                    <button type="button" aria-pressed={!!b.hidden} aria-label={b.hidden ? `Показать блок «${meta.label}»` : `Скрыть блок «${meta.label}»`} onClick={() => set(blocks.map((x, j) => (j === i ? { ...x, hidden: !x.hidden } : x)))} className={iconBtn}>{b.hidden ? "🙈" : "👁"}</button>
                    <button type="button" aria-label={`Удалить блок «${meta.label}»`} onClick={() => { set(blocks.filter((_, j) => j !== i)); if (isOpen) setOpen(null); }} className={`${iconBtn} !text-[#ff8a96]`}>✕</button>
                  </div>
                  {isOpen && (
                    <div id={`blk-${b.id}`} className="border-t border-white/10 p-3.5">
                      <BlockEditor b={b} id={`blk-${b.id}`} photos={photos} onChange={(nb) => set(blocks.map((x, j) => (j === i ? nb : x)))} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="relative">
            <button type="button" aria-expanded={adding} disabled={blocks.length >= MAX_HUB_BLOCKS} onClick={() => setAdding((v) => !v)} className="w-full rounded-2xl border border-dashed border-white/20 py-3 text-sm font-medium text-[#9db2dd] transition hover:border-[#2f8cff] hover:bg-[#2f8cff]/5 hover:text-white disabled:cursor-not-allowed disabled:opacity-40">
              + Добавить блок <span className="text-[#566380]">({blocks.length}/{MAX_HUB_BLOCKS})</span>
            </button>
            {adding && (
              <ul className="mt-2 grid gap-1.5 rounded-2xl border border-white/10 bg-[#0b0e16] p-2 sm:grid-cols-2" style={{ listStyle: "none", margin: "0.5rem 0 0" }}>
                {ALL_BLOCK_TYPES.map((t) => {
                  const m = BLOCK_META[t];
                  const disabled = isBuiltin(t) && present.has(t);
                  return (
                    <li key={t}>
                      <button
                        type="button" disabled={disabled}
                        onClick={() => { const nb = newBlock(t, blocks, cfg); set([...blocks, nb]); setOpen(isBuiltin(t) ? null : nb.id); setAdding(false); }}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent"
                      >
                        <span aria-hidden="true" className="text-lg">{m.icon}</span>
                        <span className="min-w-0">
                          <span className="block text-sm">{m.label}</span>
                          <span className="block truncate text-xs text-[#7d8bab]">{disabled ? "Уже на странице" : m.hint}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <button type="button" onClick={() => { if (window.confirm("Вернуть стандартную раскладку? Добавленные блоки будут удалены.")) { patch({ hub_blocks: null }); setOpen(null); } }} className="text-sm text-[#9db2dd] underline-offset-2 hover:text-white hover:underline">
            Сбросить к стандартному
          </button>
        </>
      )}
      <a href={`/e/${slug}/hub`} target="_blank" rel="noopener noreferrer" className="inline-block text-sm text-[#7db6ff] hover:underline">Открыть страницу ↗</a>
    </Card>
  );
}

/* ---------- оформление страницы ---------- */
function ColorRow({ id, text, value, onChange, optional }: { id: string; text: string; value: string | null; onChange: (v: string | null) => void; optional?: boolean }) {
  const valid = !!value && /^#[0-9a-fA-F]{6}$/.test(value);
  return (
    <div>
      <label htmlFor={`${id}-hex`} className={label}>{text}</label>
      <div className="flex items-center gap-2">
        <input aria-label={`${text}: выбор цвета`} type="color" value={valid ? value! : "#000000"} onChange={(e) => onChange(e.target.value)} className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-white/10 bg-transparent p-0.5" />
        <input id={`${id}-hex`} className={`${inputCls} font-mono`} maxLength={7} placeholder="#rrggbb" value={value ?? ""} onChange={(e) => onChange(e.target.value.trim() || null)} />
        {optional && value && <button type="button" aria-label={`${text}: сбросить`} onClick={() => onChange(null)} className={iconBtn}>✕</button>}
      </div>
    </div>
  );
}

function Seg<T extends string>({ name, value, options, onChange }: { name: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div>
      <span className={label}>{name}</span>
      <div className="flex flex-wrap gap-2" role="group" aria-label={name}>
        {options.map(([v, l]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`rounded-lg border px-3 py-1.5 text-sm transition ${value === v ? "border-[#2f8cff] bg-[#2f8cff]/15 text-white" : "border-white/10 text-[#9db2dd] hover:border-white/30"}`}>{l}</button>
        ))}
      </div>
    </div>
  );
}

export function HubStyleSection({ cfg, patch }: { cfg: EventConfig; patch: Patch }) {
  const st: HubStyle = cfg.hub_style ?? DEFAULT_HUB_STYLE;
  const upd = (p: Partial<HubStyle>) => patch({ hub_style: { ...st, ...p } });
  const gradient = st.bg2 !== null;
  return (
    <Card icon={Icons.palette} title="Оформление страницы" hint="Цвета, карточки, скругления и шрифт публичной страницы события.">
      <div>
        <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-[#7d8bab]">Готовые стили</div>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {HUB_PRESETS.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => patch({ hub_style: { ...p.style }, accent: p.accent })} className="group w-full overflow-hidden rounded-xl border border-white/10 text-left transition hover:border-white/40 focus-visible:outline-2 focus-visible:outline-[#7db6ff]">
                <span className="flex h-12 items-end gap-1.5 p-2" style={{ background: p.style.bg2 ? `linear-gradient(160deg, ${p.style.bg}, ${p.style.bg2})` : p.style.bg ?? undefined }}>
                  <span className="h-3 w-8 rounded-full" style={{ background: p.accent }} />
                  <span className="h-1.5 w-6 rounded" style={{ background: p.style.text ?? "#fff", opacity: 0.8 }} />
                </span>
                <span className="block px-2.5 py-1.5 text-xs text-[#c3cde2] group-hover:text-white">{p.name}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-[#7d8bab]">Пресет меняет и основной цвет события (акцент), цвета ниже можно донастроить.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <ColorRow id="hs-bg" text="Фон" value={st.bg} onChange={(v) => upd({ bg: v, ...(v ? {} : { bg2: null }) })} optional />
        <ColorRow id="hs-text" text="Цвет текста" value={st.text} onChange={(v) => upd({ text: v })} optional />
        <ColorRow id="hs-a2" text="Второй акцент (градиент кнопок)" value={st.accent2} onChange={(v) => upd({ accent2: v })} optional />
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <span className="text-sm text-[#c3cde2]">Градиент фона</span>
            <Switch checked={gradient} label="Градиент фона" onChange={(v) => upd({ bg2: v ? (st.bg2 ?? st.bg ?? "#0b1a4d") : null, ...(v && !st.bg ? { bg: "#05070f" } : {}) })} />
          </div>
          {gradient && <ColorRow id="hs-bg2" text="Второй цвет фона" value={st.bg2} onChange={(v) => upd({ bg2: v ?? st.bg ?? "#0b1a4d" })} />}
        </div>
      </div>
      {st.bg && !st.text && <p className="text-xs text-[#7d8bab]">Цвет текста не задан: для светлого фона он подберётся автоматически, для тёмного останется стандартным.</p>}

      <div className="grid gap-4 sm:grid-cols-3">
        <Seg name="Карточки" value={st.card} onChange={(v) => upd({ card: v })} options={[["glass", "Стекло"], ["solid", "Сплошные"], ["outline", "Контур"]]} />
        <Seg name="Скругление" value={st.radius} onChange={(v) => upd({ radius: v })} options={[["sm", "Малое"], ["md", "Среднее"], ["lg", "Большое"]]} />
        <Seg name="Шрифт" value={st.font} onChange={(v) => upd({ font: v })} options={[["default", "Стандарт"], ["rounded", "Округлый"], ["serif", "С засечками"]]} />
      </div>

      <button type="button" disabled={!cfg.hub_style} onClick={() => patch({ hub_style: null })} className="text-sm text-[#9db2dd] underline-offset-2 hover:text-white hover:underline disabled:opacity-40 disabled:hover:no-underline">
        Сбросить оформление
      </button>
    </Card>
  );
}

/* ---------- живое превью страницы ---------- */
export function HubPagePreview({ slug, rev }: { slug: string; rev: number }) {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1280px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const href = `/e/${slug}/hub?preview=1`;
  if (!wide)
    return (
      <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-5 text-center">
        <p className="mb-3 text-sm text-[#9db2dd]">Живое превью страницы доступно на широком экране.</p>
        <a href={`/e/${slug}/hub`} target="_blank" rel="noopener noreferrer" className="inline-block rounded-xl bg-[#2f8cff] px-5 py-2.5 text-sm font-semibold text-white">Открыть страницу</a>
      </div>
    );
  return (
    <div className="space-y-2">
      <div className="mx-auto overflow-hidden rounded-[34px] border-[8px] border-[#1a1d24] bg-black shadow-[0_30px_80px_rgba(0,0,0,0.6)]" style={{ width: 390 + 16, maxWidth: "100%" }}>
        <iframe key={rev} src={href} title="Превью страницы события" className="block h-[760px] w-full border-0" />
      </div>
      <p className="text-center text-xs text-[#7d8bab]">Обновляется после сохранения · <a href={`/e/${slug}/hub`} target="_blank" rel="noopener noreferrer" className="text-[#7db6ff] hover:underline">открыть в новой вкладке ↗</a></p>
    </div>
  );
}
