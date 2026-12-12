"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useId, useRef } from "react";
import type { Breakdown, FormField, Modules, PublicProfile, Recommendation, Theme } from "@/lib/api";
import { goalShort } from "@/lib/config";
import { AvatarFace } from "@/components/Avatar";
import "./feed-themes.css";

export interface EventBrand {
  name: string;
  slug?: string;
  logo?: string | null;
  tagline?: string | null;
  participants?: number;
}

const BAR_LABELS: [keyof Breakdown, string][] = [
  ["mutual", "Взаимная польза"],
  ["interest", "Общие интересы"],
  ["goal", "Цели совпадают"],
];

const QR_PATTERN = "1111111100000110111011010101101110110000011111111";

const pct = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 100);
/** Процент совпадения: с сервера (честный, из факторов), иначе из score. */
const percentOf = (rec: Recommendation) => rec.percent ?? pct(rec.score);

interface BarRow { key: string; label: string; value: number; detail?: string | null }
/** Строки разбора: факторы сервера (только присутствующие) или старая тройка из breakdown. */
function barsOf(rec: Recommendation): BarRow[] {
  if (rec.factors?.length) return rec.factors.map((f) => ({ key: f.key, label: f.label, value: f.score, detail: f.detail }));
  const b = breakdownOf(rec);
  return BAR_LABELS.map(([k, label]) => ({ key: k, label, value: b[k] }));
}

function breakdownOf(rec: Recommendation): Breakdown {
  return rec.breakdown ?? { mutual: rec.score, interest: rec.score, goal: rec.score };
}

function answerChips(p: PublicProfile, fields?: FormField[]) {
  return Object.entries(p.answers ?? {})
    .filter(([, v]) => v && String(v).trim())
    .map(([k, v]) => ({ key: k, value: String(v), label: fields?.find((f) => f.id === k)?.label ?? k }));
}

interface CardProps {
  theme: Theme;
  rec: Recommendation;
  viewer?: PublicProfile | null;
  fields?: FormField[];
  onLike?: () => void;
  onSkip?: () => void;
  busy?: boolean;
  /** Статичное превью: кнопки без действий, скрыты от скринридеров */
  preview?: boolean;
  slug?: string;
  position?: { i: number; total: number };
}

export function FeedCard(props: CardProps) {
  const { theme } = props;
  if (theme === "glass") return <GlassCard {...props} />;
  if (theme === "badge") return <BadgeCard {...props} />;
  return <MinimalCard {...props} />;
}

function Interests({ p, viewer, answers, fields }: { p: PublicProfile; viewer?: PublicProfile | null; answers: boolean; fields?: FormField[] }) {
  const mine = new Set((viewer?.interests ?? []).map((x) => x.toLowerCase()));
  return (
    <>
      {p.interests.slice(0, 6).map((t) => (
        <span key={t} className={`sm-chip${mine.has(t.toLowerCase()) ? " hit" : ""}`}>{t}</span>
      ))}
      {answers && answerChips(p, fields).map((a) => (
        <span key={a.key} className="sm-chip ans" title={a.label}>{a.label}: {a.value}</span>
      ))}
    </>
  );
}

function Actions({ onLike, onSkip, busy, preview, kind }: Pick<CardProps, "onLike" | "onSkip" | "busy" | "preview"> & { kind: "glass" | "minimal" | "badge" }) {
  const inert = preview || (!onLike && !onSkip);
  const common = { type: "button" as const, disabled: busy, tabIndex: inert ? -1 : 0 };
  return (
    <div className="actions" aria-hidden={inert || undefined}>
      {kind === "glass" && (
        <>
          <button {...common} className="btn glass" aria-label="Пропустить" onClick={onSkip}>✕</button>
          <button {...common} className="btn like" aria-label="Хочу познакомиться" onClick={onLike}>♥</button>
          <button {...common} className="btn glass" aria-label="Пропустить и обновить" onClick={onSkip}>↻</button>
        </>
      )}
      {kind === "minimal" && (
        <>
          <button {...common} className="skip" onClick={onSkip}>Пропустить</button>
          <button {...common} className="go" onClick={onLike}>Хочу познакомиться</button>
        </>
      )}
      {kind === "badge" && (
        <>
          <button {...common} className="skip" onClick={onSkip}>Дальше</button>
          <button {...common} className="go" onClick={onLike}>Познакомиться →</button>
        </>
      )}
    </div>
  );
}

function GlassCard({ rec, viewer, fields, ...a }: CardProps) {
  const p = rec.participant;
  const C = 170;
  const gid = `sm-ring-${useId().replace(/:/g, "")}`;
  return (
    <div className="sm-swap">
      <article className="card glass">
        <div className="head">
          <div className="ava"><AvatarFace name={p.name} url={p.avatar_url} /></div>
          <div className="who">
            <div className="name">{p.name}</div>
            <div className="role">{p.role}</div>
          </div>
          <div className="score-ring" role="img" aria-label={`Совпадение ${percentOf(rec)}%`}>
            <svg width="64" height="64" aria-hidden="true" overflow="visible">
              <circle cx="32" cy="32" r="27" stroke="rgba(255,255,255,.1)" strokeWidth="6" fill="none" />
              <circle
                className="val" cx="32" cy="32" r="27" stroke={`url(#${gid})`} strokeWidth="6" fill="none" strokeLinecap="round"
                strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(0, Math.min(1, rec.score)))}
                filter={`url(#${gid}-glow)`}
              />
              <defs>
                {/* свечение средствами SVG: CSS drop-shadow в Chromium рисует видимый квадрат слоя */}
                <filter id={`${gid}-glow`} x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="3" result="b" />
                  <feMerge>
                    <feMergeNode in="b" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <linearGradient id={gid}>
                  <stop offset="0" stopColor="var(--a)" />
                  <stop offset="1" stopColor="var(--a2)" />
                </linearGradient>
              </defs>
            </svg>
            <b>{percentOf(rec)}%</b>
          </div>
        </div>
        <div className="bars">
          {barsOf(rec).map((r) => (
            <div className="bar" key={r.key}>
              <span className="fl" title={r.label}>{r.label}</span>
              <i style={{ "--w": `${pct(r.value)}%` } as React.CSSProperties} />
              {pct(r.value)}
              {r.detail && <small className="fd">{r.detail}</small>}
            </div>
          ))}
        </div>
        <div className="blk why">
          <div className="sm-k">Почему вы</div>
          {rec.reason}
        </div>
        {p.offer && (
          <div className="blk">
            <div className="sm-k">Предлагает</div>
            {p.offer}
          </div>
        )}
        {p.seek && (
          <div className="blk">
            <div className="sm-k">Ищет</div>
            {p.seek}
          </div>
        )}
        {rec.icebreaker && <p className="ice">Начните с: «{rec.icebreaker}»</p>}
        <div className="chips">
          <Interests p={p} viewer={viewer} answers fields={fields} />
        </div>
      </article>
      <Actions kind="glass" onLike={a.onLike} onSkip={a.onSkip} busy={a.busy} preview={a.preview} />
    </div>
  );
}

function MinimalCard({ rec, viewer, fields, ...a }: CardProps) {
  const p = rec.participant;
  return (
    <div className="sm-swap">
      <article className="card">
        <div className="hero">
          <div className="ava"><AvatarFace name={p.name} url={p.avatar_url} /></div>
          <div className="score"><em>{percentOf(rec)}%</em> совпадение</div>
        </div>
        <div className="body">
          <div className="name">{p.name}</div>
          <div className="role">{[p.role, goalShort(p)].filter(Boolean).join(" · ")}</div>
          <p className="why">{rec.reason}</p>
          <div className="mini">
            {barsOf(rec).map((r) => (
              <div key={r.key}>
                <span className="fl" title={r.label}>{r.label}</span>
                <i style={{ "--w": `${pct(r.value)}%` } as React.CSSProperties} />
                {pct(r.value)}
                {r.detail && <small className="fd">{r.detail}</small>}
              </div>
            ))}
          </div>
          <div className="two">
            <div><div className="sm-k">Предлагает</div>{p.offer}</div>
            <div><div className="sm-k">Ищет</div>{p.seek}</div>
          </div>
          {rec.icebreaker && <p className="ice">«{rec.icebreaker}»</p>}
          <div className="tags">
            <Interests p={p} viewer={viewer} answers fields={fields} />
          </div>
        </div>
        <Actions kind="minimal" onLike={a.onLike} onSkip={a.onSkip} busy={a.busy} preview={a.preview} />
      </article>
    </div>
  );
}

function BadgeCard({ rec, viewer, fields, slug, position, ...a }: CardProps) {
  const p = rec.participant;
  void viewer;
  const num = String(position?.i ?? 1).padStart(3, "0");
  return (
    <div className="sm-swap">
      <div className="lanyard" aria-hidden="true" />
      <div className="stage">
        <article className="badge">
          <div className="inner">
            <div className="hole" />
            <div className="bhead">
              <div>
                <div className="mono">PARTICIPANT #{num}</div>
                <div className="ava"><AvatarFace name={p.name} url={p.avatar_url} /></div>
              </div>
              <div className="score">
                {percentOf(rec)}
                <small>MATCH SCORE</small>
              </div>
            </div>
            <div className="name">{p.name}</div>
            <div className="role">{p.role}</div>
            <div className="sgrid">
              <div><div className="k">OFFERS</div>{p.offer}</div>
              <div><div className="k">SEEKS</div>{p.seek}</div>
            </div>
            <div className="bd">
              {barsOf(rec).map((r) => (
                <div key={r.key}>
                  <span className="fl" title={r.label}>{r.label.toUpperCase()}</span>
                  <i style={{ "--w": `${pct(r.value)}%` } as React.CSSProperties} />
                  {pct(r.value)}
                  {r.detail && <small className="fd">{r.detail}</small>}
                </div>
              ))}
            </div>
            <p className="why">→ {rec.reason}</p>
            <div className="foot">
              <div className="tags">
                {p.interests.slice(0, 4).map((t) => (
                  <span key={t} className="sm-chip">#{t}</span>
                ))}
                <span className="sm-chip">GOAL:{goalShort(p).toUpperCase()}</span>
                {answerChips(p, fields).map((x) => (
                  <span key={x.key} className="sm-chip" title={x.label}>{x.label.toUpperCase()}:{x.value}</span>
                ))}
              </div>
              <div className="qr" aria-hidden="true" data-slug={slug}>
                {QR_PATTERN.split("").map((c, i) => (
                  <i key={i} className={c === "0" ? "o" : ""} />
                ))}
              </div>
            </div>
          </div>
        </article>
      </div>
      <Actions kind="badge" onLike={a.onLike} onSkip={a.onSkip} busy={a.busy} preview={a.preview} />
      <div className="hint">{"// контакты откроются после взаимного мэтча"}</div>
    </div>
  );
}

interface ScreenProps {
  theme: Theme;
  brand: EventBrand;
  modules?: Modules;
  position?: { i: number; total: number };
  inPhone?: boolean;
  /** Превью в админке: ссылки неактивны */
  preview?: boolean;
  children: React.ReactNode;
}

const cls = (t: Theme) => (t === "glass" ? "sm-a" : t === "badge" ? "sm-c" : "sm-b");

/** Рамка экрана ленты для темы: фон, шапка, нижняя панель. */
export function FeedScreen({ theme, brand, modules, position, inPhone, preview, children }: ScreenProps) {
  const ref = useRef<HTMLDivElement>(null);
  const slug = brand.slug;
  const sub = [brand.tagline, brand.participants ? `${brand.participants} участников` : null].filter(Boolean).join(" · ");

  function tilt(e: React.PointerEvent) {
    if (theme !== "badge") return;
    const badge = ref.current?.querySelector<HTMLElement>(".badge");
    const inner = ref.current?.querySelector<HTMLElement>(".inner");
    if (!badge || !inner) return;
    const r = badge.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const cx = Math.max(-0.4, Math.min(1.4, x));
    const cy = Math.max(-0.4, Math.min(1.4, y));
    badge.style.transform = `rotateY(${(cx - 0.5) * 22}deg) rotateX(${(0.5 - cy) * 22}deg)`;
    inner.style.setProperty("--mx", `${cx * 100}%`);
    inner.style.setProperty("--my", `${cy * 100}%`);
  }
  function untilt() {
    const badge = ref.current?.querySelector<HTMLElement>(".badge");
    if (badge) badge.style.transform = "";
  }

  const nav = (href: string, c: React.ReactNode) =>
    preview || !slug ? <div>{c}</div> : <Link href={href}>{c}</Link>;

  return (
    <div ref={ref} className={`sm-screen ${cls(theme)}${inPhone ? " in-phone" : ""}`} onPointerMove={tilt} onPointerLeave={untilt}>
      {theme === "glass" && (
        <div className="top">
          <div className="ttl">
            {brand.logo && <img className="sm-logo" src={brand.logo} alt="" />}
            <div>
              <h2>Для тебя</h2>
              <small>{[brand.name, sub].filter(Boolean).join(" · ")}</small>
            </div>
          </div>
          {position && <div className="pill glass">{position.i} / {position.total}</div>}
        </div>
      )}
      {theme === "minimal" && (
        <div className="top">
          <div className="event">
            {brand.logo ? <img className="cover" src={brand.logo} alt="" /> : <div className="cover" aria-hidden="true" style={{ display: "grid", placeItems: "center", color: "#fff", font: "700 17px var(--font-rubik), system-ui, sans-serif" }}>{(brand.name.trim()[0] || "?").toUpperCase()}</div>}
            <div>
              <b>{brand.name}</b>
              <span>{sub || "Нетворкинг на событии"}</span>
            </div>
          </div>
          <div className="seg">
            <div className="on">Рекомендации</div>
            {nav(`/e/${slug}/matches`, "Мэтчи")}
          </div>
        </div>
      )}
      {theme === "badge" && (
        <div className="top">
          <span>{brand.logo && <img className="sm-logo" style={{ width: 18, height: 18, borderRadius: 4, marginRight: 8, verticalAlign: "middle" }} src={brand.logo} alt="" />}SMARTMEET / {(slug || brand.name).toUpperCase().slice(0, 18)}</span>
          {position && <span>{String(position.i).padStart(2, "0")} / {String(position.total).padStart(2, "0")}</span>}
        </div>
      )}

      {children}

      {theme === "glass" && (
        <nav className="tabs glass" aria-label="Разделы">
          <div className="on"><em>◎</em>Лента</div>
          {nav(`/e/${slug}/matches`, <><em>♥</em>Мэтчи</>)}
          {preview && modules?.badge && <div><em>▣</em>Бейдж</div>}
        </nav>
      )}
      {theme === "badge" && !preview && slug && (
        <div className="hint" style={{ marginTop: 0 }}>
          <Link href={`/e/${slug}/matches`} style={{ color: "var(--a2)" }}>{"// мои мэтчи →"}</Link>
        </div>
      )}
    </div>
  );
}
