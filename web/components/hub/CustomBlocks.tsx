"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { photoSrc, type FaqItem, type HubBlock, type PartnerItem, type Photo } from "@/lib/api";
import { parseVideo } from "@/lib/hub";
import { safeUrl } from "@/components/MaterialIcon";

type Of<T extends HubBlock["type"]> = Extract<HubBlock, { type: T }>;

export function Section({ title, count, children }: { title?: string | null; count?: number; children: React.ReactNode }) {
  return (
    <section className="neon-card space-y-3 p-5">
      {title && (
        <h2 className="font-display text-lg font-semibold">
          {title}
          {count !== undefined && <span className="ml-2 text-sm font-normal text-ink3">{count}</span>}
        </h2>
      )}
      {children}
    </section>
  );
}

export interface BlockCtx { slug: string; photos: Photo[] }

/** Адрес фото события по id; undefined, если фото удалено. */
function eventPhotoSrc(ctx: BlockCtx, id: string | null | undefined): string | undefined {
  if (!id) return undefined;
  const ph = ctx.photos.find((p) => p.id === id);
  return ph ? photoSrc(ph.url) : undefined;
}

export function TextBlock({ b }: { b: Of<"text"> }) {
  const paras = b.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (!paras.length) return null;
  return (
    <Section title={b.title}>
      <div className={`space-y-3 text-[15px] leading-relaxed text-ink2 ${b.align === "center" ? "text-center" : ""}`}>
        {paras.map((p, i) => <p key={i} className="whitespace-pre-line break-words">{p}</p>)}
      </div>
    </Section>
  );
}

export function VideoBlock({ b }: { b: Of<"video"> }) {
  const v = parseVideo(b.url);
  if (!v) return null;
  return (
    <Section title={b.title}>
      {v.kind === "iframe" && (
        <div className="aspect-video w-full overflow-hidden rounded-xl border border-line bg-black">
          <iframe
            src={v.src} title={b.title || b.caption || "Видео"} loading="lazy" className="h-full w-full border-0"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups" allow="fullscreen; picture-in-picture" allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      )}
      {v.kind === "file" && (
        <video controls playsInline preload="metadata" src={v.src} className="aspect-video w-full rounded-xl border border-line bg-black" />
      )}
      {v.kind === "link" && (
        <a href={v.href} target="_blank" rel="noopener noreferrer" className="btn-ghost flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm">
          <span aria-hidden="true">▶️</span> Смотреть видео <span aria-hidden="true">↗</span>
        </a>
      )}
      {b.caption && <p className="text-center text-xs text-ink3">{b.caption}</p>}
    </Section>
  );
}

export function ImageBlock({ b, ctx }: { b: Of<"image">; ctx: BlockCtx }) {
  const src = eventPhotoSrc(ctx, b.photo_id) ?? (b.url ? safeUrl(b.url) : undefined);
  if (!src) return null;
  return (
    <figure className="space-y-2">
      {b.title && <h2 className="font-display text-lg font-semibold">{b.title}</h2>}
      <img src={src} alt={b.caption || b.title || ""} loading="lazy" referrerPolicy="no-referrer" className="w-full rounded-2xl border border-line object-cover" />
      {b.caption && <figcaption className="text-center text-xs text-ink3">{b.caption}</figcaption>}
    </figure>
  );
}

export function ButtonBlock({ b }: { b: Of<"button"> }) {
  const href = safeUrl(b.url);
  if (!href || !b.label.trim()) return null;
  return (
    <a
      href={href} target="_blank" rel="noopener noreferrer" aria-label={`${b.label} (откроется в новой вкладке)`}
      className={`block w-full rounded-xl text-center ${b.style === "ghost" ? "btn-ghost py-3 text-sm" : "btn-accent py-3.5 text-base"}`}
    >
      {b.label} <span aria-hidden="true">↗</span>
    </a>
  );
}

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

export function CountdownBlock({ b }: { b: Of<"countdown"> }) {
  const [now, setNow] = useState(() => Date.now());
  const target = new Date(b.target).getTime();
  const valid = Number.isFinite(target);
  const over = valid && now >= target;
  useEffect(() => {
    if (!valid || over) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [valid, over]);
  if (!valid) return null;
  const label = b.label?.trim() || "До начала";
  const p = parts(target - now);
  const cells: [number, string][] = [[p.d, "дн"], [p.h, "ч"], [p.m, "мин"], [p.s, "сек"]];
  return (
    <Section title={b.title}>
      {over ? (
        <p className="text-center font-display text-xl font-semibold text-cyan">Мероприятие началось</p>
      ) : (
        <div role="timer" aria-label={`${label}: ${p.d} дн ${p.h} ч ${p.m} мин`}>
          <p className="mb-2 text-center text-xs uppercase tracking-widest text-ink3">{label}</p>
          <div className="grid grid-cols-4 gap-2 text-center">
            {cells.map(([n, u]) => (
              <div key={u} className="rounded-xl border border-line bg-[var(--hub-inner,#0D1B4A)] py-2.5">
                <div className="font-display text-2xl font-bold tabular-nums text-cyan">{String(n).padStart(2, "0")}</div>
                <div className="text-[10px] uppercase tracking-widest text-ink3">{u}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Section>
  );
}

export function FaqBlock({ b }: { b: Of<"faq"> }) {
  const items: FaqItem[] = b.items.filter((i) => i.q.trim() && i.a.trim());
  if (!items.length) return null;
  return (
    <Section title={b.title ?? "Вопросы и ответы"}>
      <div className="space-y-2">
        {items.map((it, i) => (
          <details key={i} className="group rounded-xl border border-line bg-[var(--hub-inner,#0D1B4A)] px-3.5 py-2.5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 break-words">{it.q}</span>
              <span aria-hidden="true" className="shrink-0 text-ink3 transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 whitespace-pre-line break-words text-sm text-ink2">{it.a}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}

function Partner({ p, ctx }: { p: PartnerItem; ctx: BlockCtx }) {
  const logo = (p.logo_url ? safeUrl(p.logo_url) : undefined) ?? eventPhotoSrc(ctx, p.photo_id);
  const href = p.url ? safeUrl(p.url) : undefined;
  const inner = logo ? (
    <img src={logo} alt={p.name} loading="lazy" referrerPolicy="no-referrer" className="mx-auto max-h-12 w-auto max-w-full object-contain" />
  ) : (
    <span className="block truncate text-center text-sm font-medium">{p.name}</span>
  );
  const cls = "flex min-h-[3.5rem] items-center justify-center rounded-xl border border-line bg-[var(--hub-inner,#0D1B4A)] px-3 py-2";
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`${p.name} (откроется в новой вкладке)`} className={`${cls} transition hover:border-cyan`}>{inner}</a>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

export function PartnersBlock({ b, ctx }: { b: Of<"partners">; ctx: BlockCtx }) {
  const items = b.items.filter((i) => i.name.trim());
  if (!items.length) return null;
  return (
    <Section title={b.title ?? "Партнёры"}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {items.map((p, i) => <Partner key={i} p={p} ctx={ctx} />)}
      </div>
    </Section>
  );
}
