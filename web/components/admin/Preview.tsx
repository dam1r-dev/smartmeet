"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ApiError, previewRecs, sampleRecommendations, type AdminParticipant, type EventConfig, type PublicProfile, type Recommendation } from "@/lib/api";
import { applyScenario, weightSum } from "@/lib/config";
import { FeedCard, FeedScreen } from "@/components/FeedCard";
import { PhoneFrame } from "@/components/PhoneFrame";
import { Card3D } from "@/components/card3d/Card3DLazy";

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Список с плавной перестановкой (FLIP): строки едут на новые места. */
function RankedList({ items, deltas, startRank }: { items: Recommendation[]; deltas: Record<string, number>; startRank: number }) {
  const nodes = useRef(new Map<string, HTMLLIElement>());
  const prev = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    const next = new Map<string, number>();
    nodes.current.forEach((el, id) => {
      const top = el.offsetTop;
      next.set(id, top);
      const old = prev.current.get(id);
      if (old !== undefined && old !== top) {
        el.style.transition = "none";
        el.style.transform = `translateY(${old - top}px)`;
        void el.offsetHeight;
        el.style.transition = "transform 650ms cubic-bezier(0.22, 0.9, 0.25, 1)";
        el.style.transform = "";
      }
    });
    prev.current = next;
  });

  if (!items.length) return null;
  return (
    <div className="sm-rank">
      <h4>Дальше в ленте</h4>
      <ol>
        {items.map((r, i) => {
          const id = r.participant.id;
          const d = deltas[id] ?? 0;
          return (
            <li
              key={id}
              ref={(el) => {
                if (el) nodes.current.set(id, el);
                else nodes.current.delete(id);
              }}
            >
              <span className="rn">{startRank + i}</span>
              <span className="av">{(r.participant.name.trim()[0] || "?").toUpperCase()}</span>
              <span className="nm">
                <b>{r.participant.name}</b>
                <span>{r.participant.role}</span>
              </span>
              {d !== 0 && <span key={`${id}-${d}`} className={`dl ${d > 0 ? "up" : "down"}`}>{d > 0 ? "▲" : "▼"}{Math.abs(d)}</span>}
              <span className="sc">{pct(r.score)}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

interface Props {
  slug: string;
  draft: EventConfig;
  eventName: string;
  participants: AdminParticipant[];
  participantsCount: number;
  onAuthError: () => void;
}

export function PreviewPanel({ slug, draft, eventName, participants, participantsCount, onAuthError }: Props) {
  const [viewerId, setViewerId] = useState("");
  const [recs, setRecs] = useState<Recommendation[]>([]);
  const [viewer, setViewer] = useState<PublicProfile | null>(null);
  const [deltas, setDeltas] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<"feed" | "card">("feed");
  const [side, setSide] = useState<"front" | "back">("front");
  const draftRef = useRef(draft);
  const recsRef = useRef<Recommendation[]>([]);
  useEffect(() => {
    draftRef.current = draft;
  });

  const valid = draft.scenario !== "custom" || weightSum(draft.weights) > 0;
  const key = JSON.stringify([draft.scenario, draft.weights, viewerId, valid]);

  useEffect(() => {
    if (!valid) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await previewRecs(slug, { config: draftRef.current, participant_id: viewerId || null, limit: 6 });
        if (cancelled) return;
        const old = recsRef.current.map((r) => r.participant.id);
        const nd: Record<string, number> = {};
        if (old.length) res.recommendations.forEach((r, i) => {
          const was = old.indexOf(r.participant.id);
          if (was >= 0 && was !== i) nd[r.participant.id] = was - i;
        });
        recsRef.current = res.recommendations;
        setDeltas(nd);
        setRecs(res.recommendations);
        setViewer(res.viewer);
        setFailed(false);
      } catch (e) {
        if (cancelled) return;
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) onAuthError();
        else setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, key]);

  const sample = recs.length === 0 && !loading;
  const sampleRecs = useMemo(() => sampleRecommendations(applyScenario(draft).weights, null, 6), [draft]);
  const shown = recs.length ? recs : sampleRecs;
  const top = shown[0];

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const viewerIdx = participants.findIndex((p) => p.id === (viewerId || participants[0]?.id));
  const person = viewer
    ? { name: viewer.name, role: viewer.role, number: viewerIdx >= 0 ? viewerIdx + 1 : 14, qrUrl: `${origin}/c/PREVIEW` }
    : { name: "Алия", role: "Data Scientist", number: 14, qrUrl: `${origin}/c/PREVIEW` };

  const segBtn = (on: boolean) => `rounded-lg px-4 py-1.5 text-sm font-medium transition ${on ? "bg-[#2f8cff] text-white shadow" : "text-[#9db2dd] hover:text-white"}`;

  return (
    <div className="phone-fit">
      <div role="tablist" aria-label="Режим превью" className="mx-auto mb-3 flex w-fit rounded-xl border border-white/10 bg-black/30 p-1">
        <button type="button" role="tab" aria-selected={mode === "feed"} onClick={() => setMode("feed")} className={segBtn(mode === "feed")}>Лента</button>
        <button type="button" role="tab" aria-selected={mode === "card"} onClick={() => setMode("card")} className={segBtn(mode === "card")}>Карта</button>
      </div>
      <div className="mb-3 flex items-center justify-center gap-2 text-sm">
        <label htmlFor="viewer" className="text-[#8d9ab8]">Смотреть глазами:</label>
        <select
          id="viewer" value={viewerId} onChange={(e) => setViewerId(e.target.value)}
          className="max-w-[200px] rounded-xl border border-white/10 bg-black/40 px-3 py-1.5 text-sm text-white outline-none transition hover:border-white/25 focus:border-[#2f8cff]"
        >
          <option value="">{participants[0] ? `${participants[0].name} (по умолчанию)` : "Первый участник"}</option>
          {participants.slice(1).map((p) => (
            <option key={p.id} value={p.id}>{p.name} · {p.role}</option>
          ))}
        </select>
      </div>

      {mode === "card" && (
        <div>
          <Card3D
            design={draft.card_design}
            event={{ name: eventName || "Название события", tagline: draft.tagline, logo: draft.logo, accent: draft.accent }}
            person={person}
            size="lg"
            side={side}
            onSideChange={setSide}
          />
          <div className="mt-2 flex justify-center gap-2">
            {(["front", "back"] as const).map((s2) => (
              <button key={s2} type="button" onClick={() => setSide(s2)} aria-pressed={side === s2} className={`rounded-full border px-3 py-1 text-xs transition ${side === s2 ? "border-[#2f8cff] bg-[#2f8cff]/15 text-white" : "border-white/10 text-[#8d9ab8] hover:text-white"}`}>
                {s2 === "front" ? "Лицо" : "Оборот"}
              </button>
            ))}
          </div>
          <p className="mt-3 text-center text-xs text-[#6d7a99]">Потяните, чтобы повернуть. На обороте — имя и QR выбранного участника</p>
        </div>
      )}
      {mode === "feed" && (<>
      <PhoneFrame loading={loading}>
        <div style={{ "--accent": draft.accent, height: "100%" } as React.CSSProperties}>
          <FeedScreen
            theme={draft.theme}
            brand={{ name: eventName || "Название события", slug, logo: draft.logo, tagline: draft.tagline, participants: participantsCount || undefined }}
            modules={draft.modules}
            position={top ? { i: 1, total: shown.length } : undefined}
            inPhone
            preview
          >
            <div style={{ position: "relative", zIndex: 2, opacity: loading && recs.length ? 0.78 : 1, transition: "opacity .25s" }}>
              {top && (
                <FeedCard
                  key={top.participant.id}
                  theme={draft.theme}
                  rec={top}
                  viewer={viewer}
                  fields={draft.fields}
                  slug={slug}
                  position={{ i: 1, total: shown.length }}
                  preview
                />
              )}
              <RankedList items={shown.slice(1)} deltas={deltas} startRank={2} />
              {(sample || failed) && (
                <p className="px-6 pb-5 text-center text-[11px] text-white/40" style={{ position: "relative" }}>
                  {failed ? "Превью временно недоступно, показан пример" : "Пока нет участников. Показан пример"}
                </p>
              )}
            </div>
          </FeedScreen>
        </div>
      </PhoneFrame>
      <p className="mt-3 text-center text-xs text-[#6d7a99]">Превью обновляется сразу при изменении настроек</p>
      </>)}
    </div>
  );
}
