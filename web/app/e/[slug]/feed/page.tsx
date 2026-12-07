"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getRecommendations, sendLike, type Match, type Recommendation } from "@/lib/api";
import { useSession } from "@/lib/useSession";
import { Chip, ContactLinks, ErrorBox, Label, Logo, PersonHeader, Spinner } from "@/components/ui";

export default function FeedPage() {
  const { slug, token, handleError } = useSession();
  const [recs, setRecs] = useState<Recommendation[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [matched, setMatched] = useState<Match | null>(null);

  const load = useCallback(() => {
    if (!token) return;
    setError("");
    setRecs(null);
    getRecommendations(token, 5)
      .then(setRecs)
      .catch((e) => setError(handleError(e)));
  }, [token, handleError]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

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

  return (
    <div className="space-y-4 pb-8">
      <header className="flex items-center justify-between pt-1">
        <Logo size="text-2xl" />
        <Link href={`/e/${slug}/matches`} className="btn-ghost rounded-full px-4 py-2 text-sm">
          Мои мэтчи
        </Link>
      </header>

      <div>
        <h1 className="font-display text-2xl font-semibold">Вам стоит познакомиться</h1>
        <p className="text-sm text-ink3">Рекомендации AI на основе вашего профиля</p>
      </div>

      {error && <ErrorBox message={error} onRetry={load} />}
      {!error && recs === null && <Spinner text="Подбираем людей…" />}
      {recs && recs.length === 0 && (
        <div className="neon-card p-6 text-center">
          <div className="text-3xl">✨</div>
          <p className="mt-3 font-display text-lg">Пока нет новых рекомендаций, загляните позже</p>
          <p className="mt-1 text-sm text-ink3">Когда на событии появятся новые участники, мы подберём вам людей.</p>
          <div className="mt-4 flex justify-center gap-2">
            <button onClick={load} className="btn-ghost rounded-xl px-4 py-2 text-sm">Обновить</button>
            <Link href={`/e/${slug}/matches`} className="btn-accent rounded-xl px-4 py-2 text-sm">К мэтчам</Link>
          </div>
        </div>
      )}

      {recs?.map((r) => {
        const p = r.participant;
        return (
          <article key={p.id} className="neon-card space-y-4 p-5">
            <PersonHeader p={p} />
            {p.offer && (
              <div>
                <Label>Предлагает</Label>
                <p className="text-sm text-ink2">{p.offer}</p>
              </div>
            )}
            {p.seek && (
              <div>
                <Label>Ищет</Label>
                <p className="text-sm text-ink2">{p.seek}</p>
              </div>
            )}
            {p.interests.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {p.interests.map((t) => (
                  <Chip key={t}>{t}</Chip>
                ))}
              </div>
            )}
            <div className="rounded-2xl border border-cyan/40 bg-[#07163D] p-4 shadow-[0_0_18px_rgba(34,228,255,0.12)]">
              <Label>Почему стоит познакомиться</Label>
              <p className="text-sm leading-relaxed text-ink">{r.reason}</p>
              {r.icebreaker && (
                <p className="mt-3 text-sm text-ink2">
                  <span className="text-cyan">Начните с:</span> «{r.icebreaker}»
                </p>
              )}
            </div>
            <div className="flex gap-3">
              <button onClick={() => act(r, "like")} disabled={busy !== null} className="btn-accent flex-1 rounded-xl py-3 text-sm">
                Хочу познакомиться
              </button>
              <button onClick={() => act(r, "skip")} disabled={busy !== null} className="btn-ghost rounded-xl px-5 py-3 text-sm disabled:opacity-50">
                Пропустить
              </button>
            </div>
          </article>
        );
      })}

      {matched && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end justify-center bg-[#05070F]/85 p-4 backdrop-blur-sm sm:items-center">
          <div className="neon-card w-full max-w-[440px] space-y-4 border-cyan p-6 text-center shadow-[0_0_40px_rgba(34,228,255,0.35)]">
            <h2 className="glow-text font-display text-3xl font-bold">Взаимный интерес!</h2>
            <p className="text-ink2">
              Вы и {matched.participant.name} хотите познакомиться. Вот контакты:
            </p>
            <div className="text-left">
              <ContactLinks contacts={matched.contacts} />
            </div>
            <div className="flex gap-3">
              <Link href={`/e/${slug}/matches`} className="btn-accent flex-1 rounded-xl py-3 text-sm">Все мэтчи</Link>
              <button onClick={() => setMatched(null)} className="btn-ghost flex-1 rounded-xl py-3 text-sm">Дальше</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
