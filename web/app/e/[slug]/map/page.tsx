"use client";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, DEMO, checkin, getEvent, getMap, getMapState, getMe, getToken, setMapVisibility, type EventInfo, type MapData, type MapState } from "@/lib/api";
import { mapSignature, zoneColor } from "@/lib/map";
import { ErrorBox, Logo, Spinner } from "@/components/ui";
import { ThemeScope } from "@/components/ThemeScope";
import { MapCanvas } from "@/components/map/MapCanvas";

const POLL_MS = 15_000;

function Stat({ value, label, big }: { value: number; label: string; big?: boolean }) {
  return (
    <div className={`rounded-2xl border border-line bg-[var(--hub-inner,rgba(13,27,74,0.55))] text-center ${big ? "px-6 py-3" : "px-3 py-2"}`}>
      <div className={`font-display font-bold tabular-nums text-ink ${big ? "text-4xl" : "text-xl"}`}>{value}</div>
      <div className={`uppercase tracking-wider text-ink3 ${big ? "text-xs" : "text-[10px]"}`}>{label}</div>
    </div>
  );
}

function Legend() {
  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-ink3" style={{ listStyle: "none", margin: 0, padding: 0 }} aria-label="Легенда">
      <li className="flex items-center gap-1.5"><span aria-hidden="true" className="inline-block h-3.5 w-3.5 rounded-full border-2 border-cyan bg-[#0b1a4d]" /> участник в зоне</li>
      <li className="flex items-center gap-1.5"><span aria-hidden="true" className="inline-block h-0.5 w-6 rounded bg-cyan shadow-[0_0_8px_var(--cyan)]" /> взаимный мэтч</li>
      <li className="flex items-center gap-1.5"><span aria-hidden="true" className="inline-block h-3 w-3 rounded-full border-2 border-[#8b5cff] bg-[#0b1a4d] opacity-80" /> по краю — «В пути»</li>
    </ul>
  );
}

function CheckinSheet({ data, state, busy, onPick, onVisible, onClose }: {
  data: MapData; state: MapState; busy: boolean; onPick: (id: string | null) => void; onVisible: (v: boolean) => void; onClose: () => void;
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/55" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Где вы сейчас" className="sm-sheet w-full max-w-[520px] rounded-t-3xl border border-line bg-[#080e26] p-5 pb-7 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold">Где вы сейчас?</h2>
          <button type="button" onClick={onClose} aria-label="Закрыть" className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-ink">✕</button>
        </div>
        <p className="mt-1 text-xs text-ink3">Отметка действует 3 часа. Остальные увидят вас рядом с выбранной зоной.</p>
        <div className="mt-4 grid max-h-[46vh] grid-cols-2 gap-2 overflow-y-auto">
          {data.zones.map((z, i) => {
            const on = state.zone_id === z.id;
            const col = zoneColor(z, i);
            return (
              <button
                key={z.id} type="button" disabled={busy} onClick={() => onPick(z.id)} aria-pressed={on}
                className="flex items-center gap-2 rounded-2xl border px-3 py-3 text-left text-sm transition disabled:opacity-60"
                style={{ borderColor: on ? col : "var(--border)", background: on ? `color-mix(in srgb, ${col} 18%, transparent)` : "rgba(255,255,255,0.03)", boxShadow: on ? `0 0 16px -4px ${col}` : undefined }}
              >
                <span aria-hidden="true" className="text-xl">{z.emoji || "📍"}</span>
                <span className="min-w-0 flex-1 truncate font-medium text-ink">{z.name}</span>
                <span className="text-xs text-ink3">{data.counts[z.id] ?? 0}</span>
              </button>
            );
          })}
        </div>
        <button type="button" disabled={busy || !state.zone_id} onClick={() => onPick(null)} className="btn-ghost mt-3 w-full rounded-xl py-2.5 text-sm disabled:opacity-40">
          🚪 Ушёл
        </button>
        <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3 text-sm">
          <span className="text-ink">Показывать меня другим участникам (карта и список)</span>
          <input type="checkbox" checked={state.visible} onChange={(e) => onVisible(e.target.checked)} className="h-5 w-5 accent-[var(--cyan)]" />
        </label>
      </div>
    </div>
  );
}

export default function MapPage() {
  const { slug } = useParams<{ slug: string }>();
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [data, setData] = useState<MapData | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "notfound" | "error">("loading");
  const [err, setErr] = useState("");
  const screen = useSearchParams().get("screen") === "1";
  const [token, setTok] = useState<string | null>(null);
  const [selfId, setSelfId] = useState<string | null>(null);
  const [state, setState] = useState<MapState>({ zone_id: null, visible: true });
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const sig = useRef("");

  const load = useCallback(async (first = false) => {
    try {
      const d = await getMap(slug);
      const s = mapSignature(d);
      if (s !== sig.current || first) { sig.current = s; setData(d); }
      setStatus("ok");
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setStatus("notfound");
      else if (first) { setErr(e instanceof Error ? e.message : "Ошибка"); setStatus("error"); }
      // при сбое опроса молча оставляем прошлую картинку
    }
  }, [slug]);

  useEffect(() => {
    const t = getToken(slug);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTok(t);
    getEvent(slug).then(setEvent).catch(() => {});
    load(true);
    if (t) {
      if (DEMO) setSelfId("d0");
      else getMe(t).then((m) => m && setSelfId(m.participant.id));
      getMapState(t, slug).then(setState).catch(() => {});
    }
  }, [slug, load]);

  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") load(); };
    const id = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [load]);

  useEffect(() => {
    if (event) document.title = `Карта · ${event.name}`;
  }, [event]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  async function pick(zoneId: string | null) {
    if (!token || busy) return;
    setBusy(true);
    try {
      const st = await checkin(token, zoneId, slug);
      setState(st);
      setToast(zoneId ? "Отметили вас на карте" : "Отметка снята");
      setSheet(false);
      await load();
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Не удалось отметиться");
    } finally {
      setBusy(false);
    }
  }

  async function setVisible(v: boolean) {
    if (!token) return;
    setState((s) => ({ ...s, visible: v }));
    try {
      setState(await setMapVisibility(token, v, slug));
      await load();
    } catch (e) {
      setState((s) => ({ ...s, visible: !v }));
      setToast(e instanceof Error ? e.message : "Не удалось сохранить");
    }
  }

  if (status === "loading") return <Spinner />;
  if (status === "notfound")
    return (
      <div className="flex flex-1 flex-col justify-center gap-5 text-center">
        <Logo />
        <ErrorBox message={`Событие «${slug}» не найдено.`} />
        <Link href="/" className="text-sm text-cyan hover:underline">← На главную</Link>
      </div>
    );
  if (status === "error" || !data) return <div className="flex flex-1 flex-col justify-center"><ErrorBox message={err || "Ошибка загрузки"} onRetry={() => { setStatus("loading"); load(true); }} /></div>;

  const placed = data.nodes.filter((n) => n.zone_id).length;
  const name = event?.name ?? "";
  const live = (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-ink3">
      <span className="sm-live" aria-hidden="true" /> онлайн
    </span>
  );

  if (!data.enabled) {
    return (
      <ThemeScope config={event?.config} hub className="flex flex-1 flex-col justify-center gap-4 text-center">
        <div className="text-4xl" aria-hidden="true">🗺️</div>
        <h1 className="font-display text-xl font-semibold">Карта мероприятия недоступна</h1>
        <p className="text-sm text-ink2">Организатор пока не включил карту.</p>
        <Link href={`/e/${slug}/hub`} className="btn-ghost mx-auto rounded-xl px-5 py-2.5 text-sm">← К странице события</Link>
      </ThemeScope>
    );
  }

  const canvas = <MapCanvas data={data} selfId={selfId} screen={screen} showNames={screen && data.nodes.length <= 60} />;

  if (screen) {
    return (
      <ThemeScope config={event?.config} hub>
        <div className="fixed inset-0 z-50 flex flex-col gap-3 bg-[#05070f]/70 p-4 backdrop-blur-[2px] sm:p-6">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="glow-text truncate font-display text-2xl font-bold sm:text-4xl">{name || "Карта мероприятия"}</h1>
              <div className="mt-1">{live}</div>
            </div>
            <div className="flex gap-3">
              <Stat big value={data.total} label="участников" />
              <Stat big value={data.edges.length} label="мэтчей" />
              <Stat big value={placed} label="на карте" />
            </div>
          </header>
          <div className="min-h-0 flex-1">{canvas}</div>
        </div>
      </ThemeScope>
    );
  }

  return (
    <ThemeScope config={event?.config} hub className="space-y-4 pb-28">
      <header className="space-y-3 pt-1">
        <div className="flex items-center justify-between gap-3">
          <Link href={`/e/${slug}/hub`} className="text-sm text-ink3 transition hover:text-ink">← {name || "К событию"}</Link>
          {live}
        </div>
        <h1 className="glow-text font-display text-2xl font-bold leading-tight">🗺 Карта мероприятия</h1>
        <div className="grid grid-cols-3 gap-2">
          <Stat value={data.total} label="участников" />
          <Stat value={data.show_matches ? data.edges.length : 0} label="мэтчей" />
          <Stat value={placed} label="на карте" />
        </div>
      </header>

      {canvas}
      <Legend />
      {data.nodes.length === 0 && <p className="text-center text-sm text-ink3">Пока никого нет. Как только участники присоединятся, они появятся на карте.</p>}
      <p className="text-center text-[11px] text-ink3">Нажмите на человека, чтобы увидеть его мэтчи и открыть профиль · обновляется само</p>

      {token && data.zones.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-4" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
          <button type="button" onClick={() => setSheet(true)} className="btn-accent flex w-full max-w-[448px] items-center justify-center gap-2 rounded-2xl py-3.5 text-base shadow-[0_8px_30px_rgba(0,0,0,0.5)]">
            <span aria-hidden="true">📍</span>
            {state.zone_id ? `Я здесь: ${data.zones.find((z) => z.id === state.zone_id)?.name ?? "…"}` : "Я здесь"}
          </button>
        </div>
      )}
      {!token && (
        <p className="text-center text-sm text-ink2">
          Хотите отметиться на карте? <Link href={`/e/${slug}`} className="text-cyan hover:underline">Присоединитесь к событию</Link>
        </p>
      )}
      {sheet && token && <CheckinSheet data={data} state={state} busy={busy} onPick={pick} onVisible={setVisible} onClose={() => setSheet(false)} />}
      {toast && <div role="status" className="fixed inset-x-0 top-4 z-50 mx-auto w-fit max-w-[90%] rounded-full border border-line bg-[#080e26] px-4 py-2 text-sm text-ink shadow-xl">{toast}</div>}
    </ThemeScope>
  );
}
