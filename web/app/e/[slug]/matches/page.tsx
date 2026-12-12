"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getMatches, getMe, type MeResponse, type Match } from "@/lib/api";
import { useSession } from "@/lib/useSession";
import { TelegramConnect } from "@/components/TelegramConnect";
import { Chip, ContactLinks, ErrorBox, Logo, PersonHeader, Spinner } from "@/components/ui";

export default function MatchesPage() {
  const { slug, token, handleError } = useSession();
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [error, setError] = useState("");
  const [me, setMe] = useState<MeResponse | null>(null);

  const load = useCallback(() => {
    if (!token) return;
    setError("");
    setMatches(null);
    getMatches(token)
      .then(setMatches)
      .catch((e) => setError(handleError(e)));
  }, [token, handleError]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    if (token) getMe(token).then(setMe);
  }, [token]);

  return (
    <div className="space-y-4 pb-8">
      <header className="flex items-center justify-between pt-1">
        <Logo size="text-xl" />
        <div className="flex shrink-0 gap-1.5">
          <Link href={`/e/${slug}/hub`} aria-label="О событии" className="btn-ghost whitespace-nowrap rounded-full px-3 py-2 text-[13px]">
            📅
          </Link>
          <Link href={`/e/${slug}/profile`} className="btn-ghost whitespace-nowrap rounded-full px-3 py-2 text-[13px]">
            ✏️ Моя анкета
          </Link>
          <Link href={`/e/${slug}/feed`} className="btn-ghost whitespace-nowrap rounded-full px-3 py-2 text-[13px]">
            ← Лента
          </Link>
        </div>
      </header>
      <div>
        <h1 className="font-display text-2xl font-semibold">Взаимные мэтчи</h1>
        <p className="text-sm text-ink3">Люди, которым вы тоже интересны</p>
      </div>

      <TelegramConnect me={me} slug={slug} />

      {error && <ErrorBox message={error} onRetry={load} />}
      {!error && matches === null && <Spinner />}
      {matches && matches.length === 0 && (
        <div className="neon-card p-6 text-center">
          <p className="font-display text-lg">Пока нет взаимных мэтчей</p>
          <p className="mt-1 text-sm text-ink3">Отметьте интересных людей в ленте — при взаимности здесь появятся контакты.</p>
          <Link href={`/e/${slug}/feed`} className="btn-accent mt-4 inline-block rounded-xl px-5 py-2.5 text-sm">К рекомендациям</Link>
        </div>
      )}
      {matches?.map((m) => (
        <article key={m.participant.id} className="neon-card space-y-3 p-5">
          <PersonHeader p={m.participant} />
          {m.participant.interests.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {m.participant.interests.map((t) => (
                <Chip key={t}>{t}</Chip>
              ))}
            </div>
          )}
          <ContactLinks contacts={m.contacts} />
        </article>
      ))}
    </div>
  );
}
