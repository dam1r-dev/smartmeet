"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ApiError, getHub, getToken, LEVEL_LABELS, type HubData, type Level } from "@/lib/api";
import { goalShort } from "@/lib/config";
import { ErrorBox, Logo, Spinner } from "@/components/ui";
import { ThemeScope } from "@/components/ThemeScope";
import { Avatar } from "@/components/Avatar";

/**
 * Гостевой просмотр: участники события без регистрации.
 * Только публичные данные (имя, роль, цель, интересы) — без контактов и без процента совпадения.
 * Внизу закреплённая кнопка «Зарегистрироваться и искать мэтчи».
 */
export default function BrowsePage() {
  const { slug } = useParams<{ slug: string }>();
  const [hub, setHub] = useState<HubData | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [registered, setRegistered] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRegistered(!!getToken(slug));
    getHub(slug)
      .then(setHub)
      .catch((e) => setErr(e instanceof ApiError && e.status === 404 ? "Событие не найдено." : "Не удалось загрузить участников. Попробуйте обновить страницу."));
  }, [slug]);

  const people = useMemo(() => {
    const list = hub?.participants ?? [];
    const s = q.trim().toLowerCase();
    if (!s) return list;
    return list.filter((p) => [p.name, p.role, ...(p.interests || [])].join(" ").toLowerCase().includes(s));
  }, [hub, q]);

  // самые частые интересы — быстрые фильтры
  const topTags = useMemo(() => {
    const cnt = new Map<string, number>();
    for (const p of hub?.participants ?? []) for (const t of p.interests || []) cnt.set(t, (cnt.get(t) || 0) + 1);
    return [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => t);
  }, [hub]);

  if (err) return <main className="mx-auto max-w-md p-4"><ErrorBox message={err} /></main>;
  if (!hub) return <main className="grid min-h-[60vh] place-items-center"><Spinner /></main>;

  const ev = hub.event;
  const total = hub.participants_count;
  const hidden = hub.participants === null;
  const ctaHref = registered ? `/e/${slug}/feed` : `/e/${slug}`;
  const ctaText = registered ? "Открыть мою ленту мэтчей" : "Зарегистрироваться и искать мэтчи";

  return (
    <ThemeScope config={ev.config} hub className="mx-auto w-full max-w-md space-y-4 px-4 pb-32 pt-5">
      <div className="flex items-center justify-between">
        <Logo />
        <Link href={`/e/${slug}/hub`} className="text-sm text-cyan hover:underline">О событии</Link>
      </div>

      <header className="space-y-1">
        <p className="text-xs uppercase tracking-widest text-ink3">Гостевой просмотр</p>
        <h1 className="font-display text-2xl font-bold">{ev.name}</h1>
        <p className="text-ink2">
          Уже на событии: <b className="text-ink">{total}</b> {plural(total, "участник", "участника", "участников")}
        </p>
      </header>

      <div className="neon-card space-y-2 p-4 text-sm text-ink2">
        <p>👀 Вы смотрите без регистрации. Контакты и процент совпадения видны только участникам.</p>
        <p>Зарегистрируйтесь за минуту — AI подберёт тех, кто полезен именно вам, а при взаимном лайке откроются контакты.</p>
      </div>

      {hidden ? (
        <div className="neon-card p-5 text-center text-ink2">Организатор скрыл список участников. Зарегистрируйтесь, чтобы увидеть подбор.</div>
      ) : total === 0 ? (
        <div className="neon-card p-5 text-center text-ink2">Пока никто не зарегистрировался — станьте первым! Участники присоединяются постепенно.</div>
      ) : (
        <>
          <input
            className="field"
            placeholder="Поиск: имя, роль, интерес"
            aria-label="Поиск участников"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {topTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {topTags.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setQ(q === t ? "" : t)}
                  className={`rounded-full border px-3 py-1 text-xs transition ${q === t ? "border-cyan text-cyan" : "border-line text-ink2 hover:border-cyan"}`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          <ul className="space-y-2.5" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {people.map((p, i) => (
              <li key={(p.card_code || p.name) + i} className="neon-card flex gap-3 p-3.5">
                <Avatar name={p.name} url={p.avatar_url} size={52} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-display font-semibold">{p.name}</span>
                    {p.level && LEVEL_LABELS[p.level as Level] && <span className="shrink-0 text-[11px] text-ink3">{LEVEL_LABELS[p.level as Level]}</span>}
                  </div>
                  {p.role && <div className="truncate text-sm text-ink2">{p.role}</div>}
                  {p.goal && <div className="mt-1 inline-block rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-2 py-0.5 text-[11px] text-cyan">{goalShort({ goal: p.goal, goal_text: p.goal_text })}</div>}
                  {p.interests?.length > 0 && <div className="mt-1.5 truncate text-xs text-ink3">{p.interests.join(" · ")}</div>}
                </div>
              </li>
            ))}
            {people.length === 0 && <li className="text-center text-sm text-ink3">Никого не нашли по запросу «{q}»</li>}
          </ul>
        </>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-[color-mix(in_srgb,var(--bg,#05070f)_88%,transparent)] p-3 backdrop-blur">
        <div className="mx-auto max-w-md">
          <Link href={ctaHref} className="btn-accent block w-full rounded-2xl py-3.5 text-center font-semibold">{ctaText} →</Link>
        </div>
      </div>
    </ThemeScope>
  );
}

function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
