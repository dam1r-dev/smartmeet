"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getEvent, getMap, getMe, getMyCardCode, getRecommendations, sendLike, type EventInfo, type MeResponse, type Match, type Recommendation } from "@/lib/api";
import { useSession } from "@/lib/useSession";
import { ErrorBox, Spinner } from "@/components/ui";
import { FeedCard, FeedScreen } from "@/components/FeedCard";
import { MatchOverlay } from "@/components/MatchOverlay";
import { TelegramConnect } from "@/components/TelegramConnect";
import { ActivityCard } from "@/components/ActivityCard";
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
  const [cardCode, setCardCode] = useState<string | null>(null);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [hasMap, setHasMap] = useState(false);
  const [welcomeSeen, setWelcomeSeen] = useState(true); // true до чтения localStorage: без мигания
  const [noteHidden, setNoteHidden] = useState(false);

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
    if (!token) return;
    getMyCardCode(slug, token).then(setCardCode).catch(() => {});
  }, [slug, token]);

  useEffect(() => {
    if (token) getMe(token).then(setMe);
  }, [token]);

  useEffect(() => {
    getEvent(slug).then(setEvent).catch(() => {});
    getMap(slug).then((m) => setHasMap(m.enabled)).catch(() => {});
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setWelcomeSeen(localStorage.getItem(`smartmeet:feedwelcome:${slug}`) === "1");
    } catch {}
  }, [slug]);

  function dismissNote() {
    setNoteHidden(true);
    setWelcomeSeen(true);
    try { localStorage.setItem(`smartmeet:feedwelcome:${slug}`, "1"); } catch {}
  }

  async function act(r: Recommendation, action: "like" | "skip") {
    if (!token || busy) return;
    setBusy(r.participant.id);
    try {
      const res = await sendLike(token, r.participant.id, action);
      setRecs((prev) => (prev ? prev.filter((x) => x.participant.id !== r.participant.id) : prev));
      if (res.matched) setMatched(res.match);
      // следующая карточка — с самого верха (на мобильном кнопки внизу высокой карточки)
      window.scrollTo({ top: 0, behavior: "smooth" });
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
          <div className="flex flex-wrap gap-2 px-4 pb-2 pt-1">
            <Link
              href={`/e/${slug}/hub`}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-2 text-[13px] font-semibold text-white backdrop-blur transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              📅 О событии
            </Link>
            <Link
              href={`/e/${slug}/profile`}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-2 text-[13px] font-semibold text-white backdrop-blur transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              ✏️ Моя анкета
            </Link>
            {hasMap && (
              <Link
                href={`/e/${slug}/map`}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-2 text-[13px] font-semibold text-white backdrop-blur transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                🗺 Карта
              </Link>
            )}
            {cardCode && (
              <Link
                href={`/c/${cardCode}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-2 text-[13px] font-semibold text-white backdrop-blur transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M7 10h4M7 14h2M15 10.5a2.5 2.5 0 1 1 0 .01" /></svg>
                Моя визитка
              </Link>
            )}
          </div>
          <TelegramConnect me={me} variant="onTheme" slug={slug} />
          {token && <ActivityCard token={token} name={me?.participant.name ?? ""} />}
          {recs !== null && !noteHidden && (!welcomeSeen || total < 3) && (
            <div role="note" className="mx-4 mb-3 flex items-start gap-3 rounded-2xl border border-white/20 bg-white/10 p-3.5 text-[13px] leading-relaxed text-white/90 backdrop-blur">
              <span aria-hidden="true" className="text-lg">👋</span>
              <p className="min-w-0 flex-1">Участники присоединяются постепенно — не все уже зарегистрировались. Загляните позже: новые люди появятся в ленте, а мы пришлём уведомление о мэтче в Telegram.</p>
              <button type="button" onClick={dismissNote} aria-label="Скрыть подсказку" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/10 text-white/80 hover:bg-white/20">✕</button>
            </div>
          )}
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
