"use client";
/* eslint-disable @next/next/no-img-element */
import { Fragment, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ApiError, getHub, getMap, getToken, photoSrc, type EventConfig, type HubBlock, type HubData, type HubParticipant, type Material, type Photo, type ProgramItem, type Winner } from "@/lib/api";
import { ErrorBox, Logo, Spinner } from "@/components/ui";
import { ThemeScope } from "@/components/ThemeScope";
import { MATERIAL_LABEL, MaterialIcon, safeUrl } from "@/components/MaterialIcon";
import { ButtonBlock, CountdownBlock, FaqBlock, ImageBlock, PartnersBlock, Section, TextBlock, VideoBlock, type BlockCtx } from "@/components/hub/CustomBlocks";
import { defaultBlocks } from "@/lib/hub";
import { ACTIVITY_RULES } from "@/components/ActivityCard";

const FIRST_PEOPLE = 30;

/** Картинка для сетки: https или наш собственный /demo/*. */
function imgSrc(u: string): string | undefined {
  return safeUrl(u) ?? (u.startsWith("/demo/") ? u : undefined);
}

function Media({ items, title }: { items: Material[]; title?: string }) {
  const photos = items.filter((m) => m.kind === "photo" && imgSrc(m.url) && /\.(png|jpe?g|webp|gif|avif)(\?|#|$)/i.test(m.url));
  const rest = items.filter((m) => !photos.includes(m));
  return (
    <Section title={title ?? "Фото и видео"}>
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
                  <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`${MATERIAL_LABEL[m.kind]}: ${m.title} (откроется в новой вкладке)`} className="flex items-center gap-3 rounded-xl border border-line bg-[var(--hub-inner,#060c24)] p-2.5 transition hover:border-cyan">{body}</a>
                ) : (
                  <div className="flex items-center gap-3 rounded-xl border border-line bg-[var(--hub-inner,#060c24)] p-2.5">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

function People({ list, total, title }: { list: HubParticipant[]; total: number; title?: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? list : list.slice(0, FIRST_PEOPLE);
  return (
    <Section title={title ?? "Участники"} count={total}>
      <ul className="flex flex-wrap gap-2" style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {shown.map((p, i) => {
          const inner = (
            <>
              <b className="font-medium text-ink">{p.name}</b>
              {p.role && <span className="text-ink3"> · {p.role}</span>}
            </>
          );
          const cls = "block max-w-full truncate rounded-full border border-line bg-[var(--hub-inner,#0D1B4A)] px-3 py-1.5 text-xs";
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

/* ---------- Галерея + лайтбокс ---------- */
function Lightbox({ photos, index, onClose, onIndex }: { photos: Photo[]; index: number; onClose: () => void; onIndex: (i: number) => void }) {
  const n = photos.length;
  const prev = useCallback(() => onIndex((index - 1 + n) % n), [index, n, onIndex]);
  const next = useCallback(() => onIndex((index + 1) % n), [index, n, onIndex]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", h);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", h);
      document.body.style.overflow = overflow;
    };
  }, [onClose, prev, next]);
  const ph = photos[index];
  const btn = "grid h-11 w-11 place-items-center rounded-full bg-white/10 text-xl text-white backdrop-blur transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white";
  return (
    <div role="dialog" aria-modal="true" aria-label="Просмотр фото" className="fixed inset-0 z-50 flex flex-col bg-black/95" onClick={onClose}>
      <div className="flex items-center justify-between p-3 text-sm text-white/70">
        <span>{index + 1} / {n}</span>
        <button type="button" aria-label="Закрыть" onClick={onClose} className={btn}>✕</button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2" onClick={(e) => e.stopPropagation()}>
        {n > 1 && <button type="button" aria-label="Предыдущее фото" onClick={prev} className={`${btn} absolute left-2 z-10`}>‹</button>}
        <img src={photoSrc(ph.url)} alt={ph.caption || `Фото ${index + 1}`} className="max-h-full max-w-full rounded-lg object-contain" />
        {n > 1 && <button type="button" aria-label="Следующее фото" onClick={next} className={`${btn} absolute right-2 z-10`}>›</button>}
      </div>
      <p className="min-h-[3.5rem] px-6 py-4 text-center text-sm text-white/90" onClick={(e) => e.stopPropagation()}>{ph.caption}</p>
    </div>
  );
}

function Gallery({ photos, title }: { photos: Photo[]; title?: string | null }) {
  const [open, setOpen] = useState<number | null>(null);
  const [first, ...rest] = photos;
  const thumb = (ph: Photo, i: number, cls: string) => (
    <button key={ph.id} type="button" onClick={() => setOpen(i)} aria-label={ph.caption ? `Открыть фото: ${ph.caption}` : `Открыть фото ${i + 1}`} className="group relative block w-full overflow-hidden rounded-2xl border border-line">
      <img src={photoSrc(ph.url)} alt={ph.caption || `Фото ${i + 1}`} loading="lazy" className={`${cls} w-full object-cover transition duration-300 group-hover:scale-[1.03]`} />
    </button>
  );
  return (
    <section aria-label="Фото с мероприятия" className="space-y-2">
      {title && <h2 className="font-display text-lg font-semibold">{title}</h2>}
      {thumb(first, 0, "aspect-[16/9]")}
      {rest.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {rest.map((ph, i) => thumb(ph, i + 1, "aspect-[4/3]"))}
        </div>
      )}
      {open !== null && <Lightbox photos={photos} index={open} onClose={() => setOpen(null)} onIndex={setOpen} />}
    </section>
  );
}

function MediaLink({ cfg, finished }: { cfg: EventConfig; finished: boolean }) {
  const href = safeUrl(cfg.media_url ?? "");
  if (!href) return null;
  const label = cfg.media_label?.trim() || "Все фото и видео";
  return (
    <a
      href={href} target="_blank" rel="noopener noreferrer" aria-label={`${label} (откроется в новой вкладке)`}
      className={`flex w-full items-center justify-center gap-2 rounded-xl text-center ${finished ? "btn-accent py-4 text-base" : "btn-ghost py-3 text-sm"}`}
    >
      <span aria-hidden="true">📁</span> {label} <span aria-hidden="true">↗</span>
    </a>
  );
}

/* ---------- Победители ---------- */
const PODIUM: Record<1 | 2 | 3, { medal: string; color: string; order: string; lift: string }> = {
  1: { medal: "🥇", color: "#ffd166", order: "", lift: "py-6" },
  2: { medal: "🥈", color: "#c9d3e3", order: "", lift: "" },
  3: { medal: "🥉", color: "#d98f5c", order: "", lift: "" },
};

function Podium({ winners, title }: { winners: Winner[]; title?: string | null }) {
  const list = [...winners].sort((a, b) => a.place - b.place);
  return (
    <section className="neon-card space-y-4 p-5" aria-label="Победители">
      <h2 className="text-center font-display text-lg font-semibold">{title ?? "🏆 Победители"}</h2>
      <ol className="flex flex-col gap-3" style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {list.map((w) => {
          const st = PODIUM[w.place];
          return (
            <li
              key={w.place}
              className={`min-w-0 rounded-2xl border bg-[var(--hub-inner,#0D1B4A)] p-4 text-center ${st.order} ${st.lift}`}
              style={{ borderColor: st.color, boxShadow: `0 0 24px -12px ${st.color}` }}
            >
              <div className="text-3xl" aria-hidden="true">{st.medal}</div>
              <div className="sr-only">{w.place} место</div>
              <div className={`mt-1 break-words font-display font-bold leading-tight ${w.place === 1 ? "text-2xl" : "text-xl"}`} style={{ color: st.color }}>{w.team}</div>
              {w.project && <div className="mt-1.5 break-words text-sm text-ink">{w.project}</div>}
              {w.members && <div className="mt-1 break-words text-xs text-ink3">{w.members}</div>}
              {w.prize && <div className="mt-2.5 inline-block rounded-full border px-3 py-1 text-xs font-semibold" style={{ borderColor: st.color, color: st.color }}>{w.prize}</div>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ---------- Программа с отметкой «Сейчас» ---------- */
function minutesOf(t: string): number | null {
  const m = /^\s*(\d{1,2}):(\d{2})/.exec(t);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  return h < 24 && mi < 60 ? h * 60 + mi : null;
}

function localIsoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Индексы текущего и следующего пунктов; null, если сегодня не день события. */
function nowAndNext(program: ProgramItem[], eventDate: string | null, now: Date): { current: number; next: number } | null {
  if (!eventDate || eventDate !== localIsoDate(now)) return null;
  const mins = now.getHours() * 60 + now.getMinutes();
  let current = -1;
  let next = -1;
  program.forEach((it, i) => {
    const t = minutesOf(it.time);
    if (t === null) return;
    if (t <= mins) {
      if (current === -1 || t >= (minutesOf(program[current].time) ?? -1)) current = i;
    } else if (next === -1 || t < (minutesOf(program[next].time) ?? 1e9)) next = i;
  });
  // последний пункт не горит «Сейчас» вечно: через 2 часа после его начала программа считается завершённой
  if (current !== -1 && next === -1 && mins - (minutesOf(program[current].time) ?? mins) > 120) current = -1;
  return { current, next };
}

function Program({ program, eventDate, title }: { program: ProgramItem[]; eventDate: string | null; title?: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!eventDate) return;
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, [eventDate]);
  const mark = nowAndNext(program, eventDate, now);
  return (
    <Section title={title ?? "Программа"}>
      <ol className="space-y-0" style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {program.map((it, i) => {
          const isNow = mark?.current === i;
          const isNext = mark?.next === i;
          return (
            <li key={i} className="flex gap-3" aria-current={isNow ? "step" : undefined}>
              <div className={`w-14 shrink-0 pt-0.5 text-right font-display text-sm font-semibold ${isNow ? "text-ink" : "text-cyan"}`}>{it.time}</div>
              <div className="relative min-w-0 flex-1 border-l border-line pb-4 pl-4 last:pb-0">
                <span aria-hidden="true" className={`absolute top-1.5 rounded-full bg-cyan ${isNow ? "-left-[7px] h-3.5 w-3.5 animate-pulse" : "-left-[5px] h-2.5 w-2.5"} ${isNext ? "opacity-60" : ""}`} />
                <div className={isNow ? "-mt-1 rounded-xl border border-cyan bg-[color-mix(in_srgb,var(--cyan)_12%,transparent)] px-3 py-2" : ""}>
                  {(isNow || isNext) && (
                    <span className={`mb-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest ${isNow ? "btn-accent" : "border border-line text-ink3"}`}>{isNow ? "Сейчас" : "Далее"}</span>
                  )}
                  <div className="text-[15px] font-medium leading-snug">{it.title}</div>
                  {it.speaker && <div className="mt-0.5 text-sm text-ink2">{it.speaker}</div>}
                  {it.note && <div className="mt-0.5 text-xs text-ink3">{it.note}</div>}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

export default function HubPage() {
  const { slug } = useParams<{ slug: string }>();
  const [hub, setHub] = useState<HubData | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "notfound" | "error">("loading");
  const [errMsg, setErrMsg] = useState("");
  const [joined, setJoined] = useState(false);
  const [mapOn, setMapOn] = useState(false);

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
    // кнопка карты — только если карта включена и настроена (есть план или зоны)
    getMap(slug).then((m) => setMapOn(m.enabled && (m.zones.length > 0 || !!m.plan_url))).catch(() => setMapOn(false));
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
  const ctx: BlockCtx = { slug, photos: hub.photos };
  // без hub_blocks — раскладка по умолчанию (зависит от фазы); с hub_blocks — ровно тот порядок, что задал организатор
  const blocks: HubBlock[] = cfg.hub_blocks ?? defaultBlocks(cfg.phase);
  const t = (b: HubBlock) => b.title || undefined;

  function renderBlock(b: HubBlock): React.ReactNode {
    switch (b.type) {
      case "hero":
        return (
          <header className="pt-2 text-center">
            {cfg.logo ? (
              <img src={cfg.logo} alt="" className="mx-auto h-16 w-16 rounded-2xl object-cover" />
            ) : (
              <div aria-hidden="true" className="btn-accent mx-auto grid h-16 w-16 place-items-center rounded-2xl font-display text-2xl font-bold">{(event.name.trim()[0] || "?").toUpperCase()}</div>
            )}
            <p className="mt-4 text-xs uppercase tracking-widest text-ink3">{finished ? "Мероприятие завершилось" : "Мероприятие"}</p>
            <h1 className="glow-text mt-1 font-display text-3xl font-bold leading-tight">{b.title || event.name}</h1>
            {cfg.tagline && <p className="mt-2 text-sm text-ink2">{cfg.tagline}</p>}
            {meta && <p className="mt-2 text-sm text-ink">{meta}</p>}
            <p className="mt-2 text-sm text-ink3">Участников: {hub!.participants_count}</p>
          </header>
        );
      case "cta":
        return (
          <div className="space-y-2">
            {joined ? (
              <Link href={`/e/${slug}/feed`} className="btn-accent block w-full rounded-xl py-3.5 text-center text-base">Открыть мою ленту</Link>
            ) : finished ? (
              <>
                <p className="rounded-xl border border-line bg-[var(--hub-inner,#0D1B4A)] p-3 text-center text-sm text-ink2">Мероприятие завершилось. Фото, видео и итоги ниже.</p>
                <Link href={`/e/${slug}`} className="btn-ghost block w-full rounded-xl py-3 text-center text-sm">Найти знакомства на событии</Link>
              </>
            ) : (
              <>
                <Link href={`/e/${slug}`} className="btn-accent block w-full rounded-xl py-3.5 text-center text-base">Найти знакомства на событии</Link>
                <Link href={`/e/${slug}/browse`} className="btn-ghost block w-full rounded-xl py-3 text-center text-sm">👀 Сначала посмотреть участников</Link>
              </>
            )}
            {!finished && <p className="px-2 text-center text-[11px] leading-snug text-ink3">{ACTIVITY_RULES}</p>}
          </div>
        );
      case "map":
        return mapOn ? (
          <Link href={`/e/${slug}/map`} className="btn-ghost flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-center text-base">
            <span aria-hidden="true">🗺</span> {b.title || "Карта мероприятия"}
          </Link>
        ) : null;
      case "gallery":
        return hub!.photos.length > 0 ? <Gallery photos={hub!.photos} title={t(b)} /> : null;
      case "media_button":
        return <MediaLink cfg={cfg} finished={finished} />;
      case "program":
        return cfg.program.length > 0 ? <Program program={cfg.program} eventDate={cfg.event_date} title={t(b)} /> : null;
      case "winners":
        return cfg.winners.length > 0 ? <Podium winners={cfg.winners} title={t(b)} /> : null;
      case "materials":
        return hub!.materials.length > 0 ? <Media items={hub!.materials} title={t(b)} /> : null;
      case "participants":
        return hub!.participants && hub!.participants.length > 0 ? <People list={hub!.participants} total={hub!.participants_count} title={t(b)} /> : null;
      case "text": return <TextBlock b={b} />;
      case "video": return <VideoBlock b={b} />;
      case "image": return <ImageBlock b={b} ctx={ctx} />;
      case "button": return <ButtonBlock b={b} />;
      case "countdown": return <CountdownBlock b={b} />;
      case "faq": return <FaqBlock b={b} />;
      case "partners": return <PartnersBlock b={b} ctx={ctx} />;
      default: return null; // неизвестный тип (прямая совместимость)
    }
  }

  return (
    <ThemeScope config={cfg} hub className="space-y-5 pb-8">
      {blocks.filter((b) => !b.hidden).map((b) => <Fragment key={b.id}>{renderBlock(b)}</Fragment>)}

      <footer className="pt-2 text-center text-xs text-ink3">
        <a href="https://dam1r-dev.github.io/smartmeet/" target="_blank" rel="noopener noreferrer" className="hover:text-ink hover:underline">Сделано на SmartMeet</a>
      </footer>
    </ThemeScope>
  );
}
