"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ApiError, getHub, getToken, type HubData, type HubParticipant, type Material } from "@/lib/api";
import { ErrorBox, Logo, Spinner } from "@/components/ui";
import { ThemeScope } from "@/components/ThemeScope";
import { MATERIAL_LABEL, MaterialIcon, safeUrl } from "@/components/MaterialIcon";

const FIRST_PEOPLE = 30;

/** Картинка для сетки: https или наш собственный /demo/*. */
function imgSrc(u: string): string | undefined {
  return safeUrl(u) ?? (u.startsWith("/demo/") ? u : undefined);
}

function Section({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="neon-card space-y-3 p-5">
      <h2 className="font-display text-lg font-semibold">
        {title}
        {count !== undefined && <span className="ml-2 text-sm font-normal text-ink3">{count}</span>}
      </h2>
      {children}
    </section>
  );
}

function Media({ items }: { items: Material[] }) {
  const photos = items.filter((m) => m.kind === "photo" && imgSrc(m.url) && /\.(png|jpe?g|webp|gif|avif)(\?|#|$)/i.test(m.url));
  const rest = items.filter((m) => !photos.includes(m));
  return (
    <Section title="Фото и видео">
      {photos.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {photos.map((m) => (
            <li key={m.id}>
              <a href={imgSrc(m.url)} target="_blank" rel="noopener noreferrer" aria-label={`${m.title} (откроется в новой вкладке)`} className="block overflow-hidden rounded-xl border border-line">
                <img src={imgSrc(m.url)} alt={m.title} loading="lazy" className="aspect-[4/3] w-full object-cover transition hover:scale-[1.03]" />
              </a>
            </li>
          ))}
        </ul>
      )}
      {rest.length > 0 && (
        <ul className="space-y-2" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {rest.map((m) => {
            const href = safeUrl(m.url);
            const body = (
              <>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--cyan)_14%,transparent)] text-cyan"><MaterialIcon kind={m.kind} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-semibold uppercase tracking-widest text-ink3">{MATERIAL_LABEL[m.kind]}</span>
                  <span className="block truncate text-sm">{m.title}</span>
                </span>
                {href && <span aria-hidden="true" className="text-ink3">↗</span>}
              </>
            );
            return (
              <li key={m.id}>
                {href ? (
                  <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`${MATERIAL_LABEL[m.kind]}: ${m.title} (откроется в новой вкладке)`} className="flex items-center gap-3 rounded-xl border border-line bg-[#060c24] p-2.5 transition hover:border-cyan">{body}</a>
                ) : (
                  <div className="flex items-center gap-3 rounded-xl border border-line bg-[#060c24] p-2.5">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

function People({ list, total }: { list: HubParticipant[]; total: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? list : list.slice(0, FIRST_PEOPLE);
  return (
    <Section title="Участники" count={total}>
      <ul className="flex flex-wrap gap-2" style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {shown.map((p, i) => {
          const inner = (
            <>
              <b className="font-medium text-ink">{p.name}</b>
              {p.role && <span className="text-ink3"> · {p.role}</span>}
            </>
          );
          const cls = "block max-w-full truncate rounded-full border border-line bg-[#0D1B4A] px-3 py-1.5 text-xs";
          return (
            <li key={`${p.card_code ?? p.name}-${i}`} className="max-w-full">
              {p.card_code ? <Link href={`/c/${encodeURIComponent(p.card_code)}`} className={`${cls} transition hover:border-cyan`}>{inner}</Link> : <span className={cls}>{inner}</span>}
            </li>
          );
        })}
      </ul>
      {list.length > FIRST_PEOPLE && (
        <button type="button" onClick={() => setAll((v) => !v)} className="btn-ghost w-full rounded-xl py-2.5 text-sm">
          {all ? "Свернуть" : `Показать всех (${list.length})`}
        </button>
      )}
    </Section>
  );
}

export default function HubPage() {
  const { slug } = useParams<{ slug: string }>();
  const [hub, setHub] = useState<HubData | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "notfound" | "error">("loading");
  const [errMsg, setErrMsg] = useState("");
  const [joined, setJoined] = useState(false);

  function load() {
    setState("loading");
    getHub(slug)
      .then((h) => {
        setHub(h);
        setState("ok");
      })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 404) setState("notfound");
        else {
          setErrMsg(e instanceof Error ? e.message : "Ошибка");
          setState("error");
        }
      });
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setJoined(!!getToken(slug));
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    if (hub) document.title = hub.event.name;
  }, [hub]);

  if (state === "loading") return <Spinner />;
  if (state === "notfound")
    return (
      <div className="flex flex-1 flex-col justify-center gap-5 text-center">
        <Logo />
        <ErrorBox message={`Событие «${slug}» не найдено. Проверьте ссылку или отсканируйте карту ещё раз.`} />
        <Link href="/" className="text-sm text-cyan hover:underline">← На главную</Link>
      </div>
    );
  if (state === "error" || !hub)
    return (
      <div className="flex flex-1 flex-col justify-center gap-5">
        <ErrorBox message={errMsg || "Ошибка загрузки"} onRetry={load} />
      </div>
    );

  const { event } = hub;
  const cfg = event.config;
  const finished = cfg.phase === "finished";
  const meta = [cfg.date_text, cfg.place].filter(Boolean).join(" · ");
  const media = hub.materials.length > 0 ? <Media items={hub.materials} /> : null;
  const program = cfg.program.length > 0 && (
    <Section title="Программа">
      <ol className="space-y-0" style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {cfg.program.map((it, i) => (
          <li key={i} className="flex gap-3">
            <div className="w-14 shrink-0 pt-0.5 text-right font-display text-sm font-semibold text-cyan">{it.time}</div>
            <div className="relative min-w-0 flex-1 border-l border-line pb-4 pl-4 last:pb-0">
              <span aria-hidden="true" className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-cyan" />
              <div className="text-[15px] font-medium leading-snug">{it.title}</div>
              {it.speaker && <div className="mt-0.5 text-sm text-ink2">{it.speaker}</div>}
              {it.note && <div className="mt-0.5 text-xs text-ink3">{it.note}</div>}
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );

  return (
    <ThemeScope config={cfg} className="space-y-5 pb-8">
      <header className="pt-2 text-center">
        {cfg.logo ? (
          <img src={cfg.logo} alt="" className="mx-auto h-16 w-16 rounded-2xl object-cover" />
        ) : (
          <div aria-hidden="true" className="btn-accent mx-auto grid h-16 w-16 place-items-center rounded-2xl font-display text-2xl font-bold">{(event.name.trim()[0] || "?").toUpperCase()}</div>
        )}
        <p className="mt-4 text-xs uppercase tracking-widest text-ink3">{finished ? "Мероприятие завершилось" : "Мероприятие"}</p>
        <h1 className="glow-text mt-1 font-display text-3xl font-bold leading-tight">{event.name}</h1>
        {cfg.tagline && <p className="mt-2 text-sm text-ink2">{cfg.tagline}</p>}
        {meta && <p className="mt-2 text-sm text-ink">{meta}</p>}
        <p className="mt-2 text-sm text-ink3">Участников: {hub.participants_count}</p>
      </header>

      <div className="space-y-2">
        {joined ? (
          <Link href={`/e/${slug}/feed`} className="btn-accent block w-full rounded-xl py-3.5 text-center text-base">Открыть мою ленту</Link>
        ) : finished ? (
          <>
            <p className="rounded-xl border border-line bg-[#0D1B4A] p-3 text-center text-sm text-ink2">Мероприятие завершилось. Фото, видео и итоги ниже.</p>
            <Link href={`/e/${slug}`} className="btn-ghost block w-full rounded-xl py-3 text-center text-sm">Найти знакомства на событии</Link>
          </>
        ) : (
          <Link href={`/e/${slug}`} className="btn-accent block w-full rounded-xl py-3.5 text-center text-base">Найти знакомства на событии</Link>
        )}
      </div>

      {finished ? <>{media}{program}</> : <>{program}{media}</>}
      {hub.participants && hub.participants.length > 0 && <People list={hub.participants} total={hub.participants_count} />}

      <footer className="pt-2 text-center text-xs text-ink3">
        <a href="https://dam1r-dev.github.io/smartmeet/" target="_blank" rel="noopener noreferrer" className="hover:text-ink hover:underline">Сделано на SmartMeet</a>
      </footer>
    </ThemeScope>
  );
}
