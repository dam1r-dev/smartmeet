"use client";
/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, deleteMapPlan, getActivityTop, getMap, mapPlanSrc, putMap, putMapPlan, type MapData, type MapZone, type TopRow } from "@/lib/api";
import { makeZoneId, resizePlan, zoneColor } from "@/lib/map";
import { useOrigin } from "@/lib/useOrigin";
import { Card, Icons, Switch, inputCls } from "@/components/admin/Sections";

const MAX_ZONES = 20;
const sameZones = (a: MapZone[], b: MapZone[]) => JSON.stringify(a) === JSON.stringify(b);
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n * 10) / 10));

/** Раздел «Карта мероприятия» в кабинете организатора: план, зоны, переключатели и топ активности. */
export function MapEditor({ slug, onAuthError }: { slug: string; onAuthError: () => void }) {
  const origin = useOrigin();
  const [data, setData] = useState<MapData | null>(null);
  const [zones, setZones] = useState<MapZone[]>([]);
  const [saved, setSaved] = useState<MapZone[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [aspect, setAspect] = useState(4 / 3);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [top, setTop] = useState<TopRow[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const fail = useCallback((e: unknown) => {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) onAuthError();
    else setError(e instanceof Error ? e.message : "Ошибка");
  }, [onAuthError]);

  useEffect(() => {
    let alive = true;
    getMap(slug).then((d) => { if (alive) { setData(d); setZones(d.zones); setSaved(d.zones); } }).catch((e) => alive && setError(e instanceof Error ? e.message : "Ошибка"));
    getActivityTop(slug).then((t) => alive && setTop(t)).catch(fail);
    return () => { alive = false; };
  }, [slug, fail]);

  const dirty = !sameZones(zones, saved);
  const flash = (m: string) => { setNote(m); setTimeout(() => setNote(""), 2500); };

  async function save(patch: { zones?: MapZone[]; show_matches?: boolean; enabled?: boolean; watermark?: string }) {
    setError("");
    setBusy(true);
    try {
      const d = await putMap(slug, patch);
      setData(d);
      if (patch.zones) { setZones(d.zones); setSaved(d.zones); }
      flash("Сохранено ✓");
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  async function onPlan(files: FileList | null) {
    const f = files?.[0];
    if (!f) return;
    setError("");
    setBusy(true);
    try {
      const url = await resizePlan(f);
      setData(await putMapPlan(slug, url));
      flash("План загружен ✓");
    } catch (e) { fail(e); } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  async function removePlan() {
    setError("");
    setBusy(true);
    try {
      await deleteMapPlan(slug);
      setData(await getMap(slug));
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  function addAt(x: number, y: number) {
    if (zones.length >= MAX_ZONES) { setError(`Не более ${MAX_ZONES} зон`); return; }
    const name = `Зона ${zones.length + 1}`;
    const z: MapZone = { id: makeZoneId(name, zones.map((q) => q.id)), name, emoji: "📍", x: clamp(x), y: clamp(y), color: null };
    setZones((l) => [...l, z]);
    setSel(z.id);
  }

  const set = (id: string, p: Partial<MapZone>) => setZones((l) => l.map((z) => (z.id === id ? { ...z, ...p } : z)));
  const nameBad = zones.some((z) => !z.name.trim());
  const mapUrl = `${origin}/e/${slug}/map`;

  return (
    <Card icon={Icons.target} title="Карта мероприятия" hint="Живая карта для участников: зоны на плане, кто где находится и кто с кем сматчился. Откройте её на большом экране на стойке.">
      {!data ? (
        <p className="text-sm text-[#7d8bab]">{error || "Загружаем…"}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <label className="flex items-center gap-2 text-sm text-[#c9d6f2]"><Switch checked={data.enabled} onChange={(v) => save({ enabled: v })} label="Карта включена" /> Карта включена</label>
            <label className="flex items-center gap-2 text-sm text-[#c9d6f2]"><Switch checked={data.show_matches} onChange={(v) => save({ show_matches: v })} label="Показывать мэтчи" /> Показывать мэтчи линиями</label>
          </div>
          <div>
            <label htmlFor="map-wm" className="mb-1.5 block text-sm text-[#c3cde2]">Надпись на фоне карты</label>
            <input
              id="map-wm" key={data.watermark ?? ""} defaultValue={data.watermark ?? ""} maxLength={60} placeholder="Например, TECHNOPARK EXPO 2026"
              onBlur={(e) => { const v = e.target.value.trim(); if (v !== (data.watermark ?? "")) save({ watermark: v }); }}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
              className="w-full max-w-md rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm outline-none transition focus:border-[#2f8cff]"
            />
            <p className="mt-1 text-xs text-[#6d7a99]">Крупная полупрозрачная надпись в центре карты. Сохраняется, когда уходите из поля. Пусто — без надписи.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={`/e/${slug}/map`} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-white/15 px-4 py-2 text-sm text-[#cfe0ff] transition hover:border-[#2f8cff] hover:text-white">Открыть карту ↗</a>
            <a href={`/e/${slug}/map?screen=1`} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-white/15 px-4 py-2 text-sm text-[#cfe0ff] transition hover:border-[#2f8cff] hover:text-white">Режим для экрана ↗</a>
            <span className="self-center text-xs text-[#6f7c9b]">{origin ? `${mapUrl}?screen=1` : ""}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input ref={fileRef} id="map-plan" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => onPlan(e.target.files)} />
            <label htmlFor="map-plan" className={`inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#2f8cff] px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 ${busy ? "pointer-events-none opacity-50" : ""}`}>
              {data.plan_url ? "Заменить план" : "+ Загрузить план"}
            </label>
            {data.plan_url && <button type="button" onClick={removePlan} disabled={busy} className="rounded-xl px-3 py-2 text-sm text-[#ff8a96] transition hover:bg-[#ff4d4f]/10">Убрать план</button>}
            <span className="text-sm text-[#8d9ab8]">План сжимается до 2000 px. Без плана будет тёмная сетка.</span>
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-[#7d8bab]">Зоны ({zones.length}/{MAX_ZONES}) · кликните по плану, чтобы добавить</div>
            <div
              className="relative w-full cursor-crosshair overflow-hidden rounded-2xl border border-white/15"
              style={{ aspectRatio: String(aspect), background: "linear-gradient(rgba(120,160,255,.08) 1px,transparent 1px) 0 0/32px 32px, linear-gradient(90deg,rgba(120,160,255,.08) 1px,transparent 1px) 0 0/32px 32px, #070d24" }}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                addAt(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100);
              }}
              role="button" tabIndex={0} aria-label="План: кликните, чтобы добавить зону"
              onKeyDown={(e) => { if (e.key === "Enter") addAt(50, 50); }}
            >
              {data.plan_url && (
                <img
                  src={mapPlanSrc(data.plan_url)} alt="План" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full select-none opacity-60"
                  onLoad={(e) => { const im = e.currentTarget; if (im.naturalWidth) setAspect(Math.max(0.8, Math.min(2.4, im.naturalWidth / im.naturalHeight))); }}
                />
              )}
              {zones.map((z, i) => (
                <button
                  key={z.id} type="button" aria-label={`Зона ${z.name}`}
                  onClick={(e) => { e.stopPropagation(); setSel(z.id); }}
                  className="absolute grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 text-sm transition"
                  style={{ left: `${z.x}%`, top: `${z.y}%`, borderColor: zoneColor(z, i), background: "rgba(7,13,36,.85)", boxShadow: sel === z.id ? `0 0 0 3px #fff, 0 0 16px ${zoneColor(z, i)}` : `0 0 10px ${zoneColor(z, i)}` }}
                >
                  {z.emoji || i + 1}
                </button>
              ))}
            </div>
          </div>

          {zones.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-white/15 p-4 text-center text-sm text-[#7d8bab]">Зон пока нет: участники будут собраны в общее облако. Добавьте зоны кликом по плану.</p>
          ) : (
            <ul className="space-y-2">
              {zones.map((z, i) => (
                <li key={z.id} className={`space-y-2 rounded-2xl border bg-black/20 p-3 ${sel === z.id ? "border-[#2f8cff]" : "border-white/10"}`} onClick={() => setSel(z.id)}>
                  <div className="flex items-center gap-2">
                    <input aria-label={`Зона ${i + 1}: эмодзи`} className={`${inputCls} !w-16 shrink-0 text-center`} maxLength={4} value={z.emoji ?? ""} onChange={(e) => set(z.id, { emoji: e.target.value || null })} />
                    <input aria-label={`Зона ${i + 1}: название`} className={inputCls} maxLength={40} placeholder="Название" value={z.name} onChange={(e) => set(z.id, { name: e.target.value })} />
                    <input aria-label={`Зона ${i + 1}: цвет`} type="color" className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-white/10 bg-transparent" value={zoneColor(z, i).slice(0, 7)} onChange={(e) => set(z.id, { color: e.target.value })} />
                    <button type="button" aria-label={`Удалить зону ${z.name}`} onClick={() => setZones((l) => l.filter((q) => q.id !== z.id))} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[#ff8a96] transition hover:bg-[#ff4d4f]/10">✕</button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-sm text-[#9db2dd]">
                    {(["x", "y"] as const).map((ax) => (
                      <span key={ax} className="flex items-center gap-1">
                        {ax.toUpperCase()}
                        <button type="button" aria-label={`${ax} минус`} onClick={() => set(z.id, { [ax]: clamp(z[ax] - 1) })} className="h-8 w-8 rounded-lg bg-white/5 hover:bg-white/10">−</button>
                        <input aria-label={`Зона ${i + 1}: ${ax}`} type="number" min={0} max={100} step={0.5} className={`${inputCls} !w-20 !px-2 !py-1.5 text-center`} value={z[ax]} onChange={(e) => set(z.id, { [ax]: clamp(Number(e.target.value) || 0) })} />
                        <button type="button" aria-label={`${ax} плюс`} onClick={() => set(z.id, { [ax]: clamp(z[ax] + 1) })} className="h-8 w-8 rounded-lg bg-white/5 hover:bg-white/10">+</button>
                      </span>
                    ))}
                    <span className="text-xs text-[#6f7c9b]">% от плана</span>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {error && <p role="alert" className="text-sm text-[#ff8a96]">{error}</p>}
          <div className="flex items-center gap-3">
            <button type="button" disabled={!dirty || busy || nameBad} onClick={() => save({ zones })} className="rounded-xl bg-[#2f8cff] px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/40">
              {busy ? "Сохраняем…" : "Сохранить зоны"}
            </button>
            {dirty && <button type="button" onClick={() => setZones(saved)} className="text-sm text-[#9db2dd] hover:text-white">Сбросить</button>}
            {note && <span role="status" className="text-sm text-[#4ade80]">{note}</span>}
            {nameBad && <span className="text-sm text-[#ff9aa8]">У каждой зоны должно быть название</span>}
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-[#7d8bab]">Топ активности · награда: NFC-карта мероприятия</div>
            {top === null ? (
              <p className="text-sm text-[#7d8bab]">Загружаем…</p>
            ) : top.length === 0 ? (
              <p className="text-sm text-[#7d8bab]">Участников пока нет.</p>
            ) : (
              <ol className="space-y-1">
                {top.map((t, i) => (
                  <li key={i} className="flex items-center gap-3 rounded-xl bg-black/20 px-3 py-2 text-sm">
                    <span className="w-6 text-center font-display font-semibold text-[#7db6ff]">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-white">{t.name}</span>
                    <span className="font-display font-semibold tabular-nums text-[#c9d6f2]">{t.score}</span>
                  </li>
                ))}
              </ol>
            )}
            <button type="button" onClick={() => getActivityTop(slug).then(setTop).catch(fail)} className="mt-2 text-sm text-[#9db2dd] hover:text-white">Обновить</button>
          </div>
        </>
      )}
    </Card>
  );
}
