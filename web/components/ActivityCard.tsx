"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { getActivity, type Activity } from "@/lib/api";

const RULES = "🏆 Самые активные участники получат NFC-карту мероприятия. Чтобы участвовать, в конце мероприятия подойдите к стойке SmartMeet и покажите этот экран.";

function Ring({ score, size = 96 }: { score: number; size?: number }) {
  const r = size / 2 - 7;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Активность: ${score} из 100`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="7" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--cyan, #22e4ff)" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(100, score)) / 100)} style={{ filter: "drop-shadow(0 0 6px var(--cyan, #22e4ff))", transition: "stroke-dashoffset .8s ease" }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="font-display text-2xl font-bold leading-none text-white">{score}</div>
          <div className="mt-0.5 text-[9px] uppercase tracking-widest text-white/60">из 100</div>
        </div>
      </div>
    </div>
  );
}

function Counter({ name, a, onClose }: { name: string; a: Activity; onClose: () => void }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    const ov = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { clearInterval(t); window.removeEventListener("keydown", k); document.body.style.overflow = ov; };
  }, [onClose]);
  const p = (n: number) => String(n).padStart(2, "0");
  // портал в body: внутри ленты есть предки с transform/filter, из-за них fixed-окно съезжало и обрезалось
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Мой результат для стойки" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-[#05070f] p-6 text-center">
      <button type="button" onClick={onClose} aria-label="Закрыть" className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-xl text-white">✕</button>
      <div className="text-xs font-semibold uppercase tracking-[0.3em] text-white/50">SmartMeet · активность</div>
      <h2 className="max-w-full break-words font-display text-4xl font-bold leading-tight text-white sm:text-6xl">{name}</h2>
      <Ring score={a.score} size={200} />
      <div className="font-display text-3xl font-bold text-white sm:text-5xl">#{a.rank} <span className="text-white/50">из {a.total}</span></div>
      <div className="rounded-2xl border border-white/15 bg-white/5 px-6 py-3 font-display text-3xl tabular-nums text-[#22e4ff] sm:text-5xl" style={{ textShadow: "0 0 18px #22e4ff88" }}>
        {p(now.getHours())}:{p(now.getMinutes())}:{p(now.getSeconds())}
      </div>
      <div className="text-sm text-white/60">{now.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })}</div>
    </div>,
    document.body,
  );
}

/** «Моя активность»: кольцо баллов, место среди участников, разбор и правила награды NFC-картой. */
export function ActivityCard({ token, name, defaultOpen = false }: { token: string; name: string; defaultOpen?: boolean }) {
  const [a, setA] = useState<Activity | null>(null);
  const [open, setOpen] = useState(defaultOpen);
  const [counter, setCounter] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () => getActivity(token).then((x) => { if (alive) { setA(x); setFailed(false); } }).catch(() => alive && setFailed(true));
    load();
    // пересчёт при возврате на вкладку: баллы растут от лайков и отметок
    const vis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", vis);
    return () => { alive = false; document.removeEventListener("visibilitychange", vis); };
  }, [token]);

  if (failed && !a) return null; // старый сервер без /me/activity: карточка просто не показывается

  return (
    <section aria-label="Моя активность" className="mx-4 mb-3 overflow-hidden rounded-2xl border border-white/20 bg-white/10 text-white backdrop-blur">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-white">
        {a ? <Ring score={a.score} size={52} /> : <div className="h-[52px] w-[52px] shrink-0 animate-pulse rounded-full bg-white/10" />}
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">Моя активность</div>
          <div className="text-xs text-white/70">{a ? `#${a.rank} из ${a.total} · награда: NFC-карта мероприятия` : "Считаем…"}</div>
        </div>
        <span aria-hidden="true" className={`text-white/70 transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
      </button>
      {open && a && (
        <div className="space-y-3 border-t border-white/15 px-4 pb-4 pt-3">
          <div className="flex items-center gap-4">
            <Ring score={a.score} />
            <div>
              <div className="font-display text-3xl font-bold">#{a.rank} <span className="text-lg font-medium text-white/60">из {a.total}</span></div>
              <div className="text-xs text-white/70">место среди участников</div>
            </div>
          </div>
          <ul className="space-y-2" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {a.breakdown.map((r) => (
              <li key={r.label}>
                <div className="flex justify-between gap-2 text-[13px]">
                  <span>{r.label}: <span className="text-white/70">{r.value}</span></span>
                  <span className="tabular-nums text-white/80">{r.points}/{r.max_points}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full" style={{ width: `${r.max_points ? (r.points / r.max_points) * 100 : 0}%`, background: "var(--cyan, #22e4ff)", transition: "width .6s ease" }} />
                </div>
              </li>
            ))}
          </ul>
          <p className="rounded-xl bg-black/25 p-3 text-[13px] leading-relaxed text-white/90">{RULES}</p>
          <button type="button" onClick={() => setCounter(true)} className="btn-accent w-full rounded-xl py-3 text-sm">Показать на стойке</button>
        </div>
      )}
      {counter && a && <Counter name={name} a={a} onClose={() => setCounter(false)} />}
    </section>
  );
}

export { RULES as ACTIVITY_RULES };
