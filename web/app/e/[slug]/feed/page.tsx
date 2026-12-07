"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getEvent, getRecommendations, sendLike, type EventInfo, type Match, type Recommendation } from "@/lib/api";
import { useSession } from "@/lib/useSession";
import { ErrorBox, Spinner } from "@/components/ui";
import { FeedCard, FeedScreen } from "@/components/FeedCard";
import { MatchOverlay } from "@/components/MatchOverlay";
import { ThemeScope } from "@/components/ThemeScope";
import { DEFAULT_CONFIG } from "@/lib/config";

export default function FeedPage() {
  const { slug, token, handleError } = useSession();
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [recs, setRecs] = useState<Recommendation[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [matched, setMatched] = useState<Match | null>(null);

  const load = useCallback(() => {
    if (!token) return;
    setError("");
    setRecs(null);
    getRecommendations(token, 5)
      .then((r) => {
        setRecs(r);
        setTotal(r.length);
      })
      .catch((e) => setError(handleError(e)));
  }, [token, handleError]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    getEvent(slug).then(setEvent).catch(() => {});
  }, [slug]);

  async function act(r: Recommendation, action: "like" | "skip") {
    if (!token || busy) return;
    setBusy(r.participant.id);
    try {
      const res = await sendLike(token, r.participant.id, action);
      setRecs((prev) => (prev ? prev.filter((x) => x.participant.id !== r.participant.id) : prev));
      if (res.matched) setMatched(res.match);
    } catch (e) {
      setError(handleError(e));
    } finally {
      setBusy(null);
    }
  }

  const config = event?.config ?? DEFAULT_CONFIG;
  const top = recs?.[0];

  return (
    <ThemeScope config={event?.config} className="-mx-4 -my-6">
      <FeedScreen
        theme={config.theme}
        brand={{ name: event?.name ?? "", slug, logo: config.logo, tagline: config.tagline, participants: event?.participants_count }}
        modules={config.modules}
        position={recs && top ? { i: total - recs.length + 1, total } : undefined}
      >
        <div style={{ position: "relative", zIndex: 2, paddingBottom: 8 }}>
          {error && (
            <div className="px-4">
              <ErrorBox message={error} onRetry={load} />
            </div>
          )}
          {!error && recs === null && <Spinner text="Подбираем людей…" />}
          {recs && !top && (
            <div className="empty">
              <div className="text-3xl">✨</div>
              <p className="mt-3 font-display text-lg text-white">Пока нет новых рекомендаций</p>
              <p className="mt-1 text-sm">Когда на событии появятся новые участники, мы подберём вам людей.</p>
              <div className="mt-4 flex justify-center gap-2">
                <button onClick={load} className="btn-ghost rounded-xl px-4 py-2 text-sm">Обновить</button>
                <Link href={`/e/${slug}/matches`} className="btn-accent rounded-xl px-4 py-2 text-sm">К мэтчам</Link>
              </div>
            </div>
          )}
          {top && (
            <FeedCard
              key={top.participant.id}
              theme={config.theme}
              rec={top}
              fields={config.fields}
              slug={slug}
              position={{ i: total - (recs?.length ?? 0) + 1, total }}
              busy={busy !== null}
              onLike={() => act(top, "like")}
              onSkip={() => act(top, "skip")}
            />
          )}
        </div>
      </FeedScreen>
      {matched && <MatchOverlay match={matched} slug={slug} onClose={() => setMatched(null)} />}
    </ThemeScope>
  );
}
