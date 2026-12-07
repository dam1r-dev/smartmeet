"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Card3D } from "@/components/card3d/Card3DLazy";
import { CardThumb } from "@/components/card3d/CardThumb";
import { Logo } from "@/components/ui";
import { ApiError, getCard, type CardOut } from "@/lib/api";
import { getCollection, removeFromCollection, type CollectionItem } from "@/lib/collection";
import { useOrigin } from "@/lib/useOrigin";

type Slot = { item: CollectionItem; state: "loading" | "ok" | "gone" | "error"; card?: CardOut };

export default function CardsPage() {
  const origin = useOrigin();
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [open, setOpen] = useState<CardOut | null>(null);

  const load = useCallback(() => {
    const items = getCollection();
    setSlots(items.map((item) => ({ item, state: "loading" })));
    items.forEach((item) => {
      getCard(item.code)
        .then((card) => setSlots((s) => s && s.map((x) => (x.item.code === item.code ? { ...x, state: "ok", card } : x))))
        .catch((e) => {
          const gone = e instanceof ApiError && e.status === 404;
          setSlots((s) => s && s.map((x) => (x.item.code === item.code ? { ...x, state: gone ? "gone" : "error" } : x)));
        });
    });
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", h);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", h);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const visible = (slots ?? []).filter((s) => s.state !== "gone");
  const empty = slots !== null && visible.length === 0 && slots.every((s) => s.state !== "loading");

  return (
    <div className="flex flex-1 flex-col gap-6 py-2">
      <header className="flex items-center justify-between">
        <Link href="/" aria-label="SmartMeet"><Logo size="text-xl" /></Link>
        <Link href="/" className="text-sm text-ink3 hover:text-ink">← На главную</Link>
      </header>

      <div>
        <h1 className="font-display text-3xl font-bold leading-tight">Мои карточки событий</h1>
        <p className="mt-2 text-sm text-ink3">Коллекция хранится на этом устройстве. Карточка появляется здесь, когда вы регистрируетесь на событии или открываете свою карту.</p>
      </div>

      {slots === null && <div className="h-40" aria-hidden />}

      {empty && (
        <div className="neon-card flex flex-col items-center gap-4 p-8 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-blue/15 text-cyan" aria-hidden>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M7 10h4M7 14h2M15.5 9a3 3 0 0 1 0 6M18 7a6 6 0 0 1 0 10" /></svg>
          </div>
          <h2 className="font-display text-xl font-semibold">Пока пусто</h2>
          <p className="max-w-xs text-sm text-ink2">Приложите NFC-карту участника к телефону или отсканируйте её QR, а затем откройте свою карту. Она сохранится здесь.</p>
          <Link href="/e/demo" className="btn-accent rounded-xl px-5 py-2.5 text-sm">Попробовать на демо-событии</Link>
        </div>
      )}

      {visible.length > 0 && (
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {visible.map(({ item, state, card }) => (
            <li key={item.code}>
              {state === "loading" && (
                <div className="space-y-2" aria-busy>
                  <div className="aspect-[1.586/1] w-full animate-pulse rounded-[4%] bg-white/5" />
                  <div className="h-4 w-1/2 animate-pulse rounded bg-white/5" />
                </div>
              )}
              {state === "error" && (
                <div className="neon-card flex aspect-[1.586/1] flex-col items-center justify-center gap-2 p-4 text-center text-sm text-ink3">
                  <span>Не удалось загрузить «{item.eventName}»</span>
                  <button type="button" onClick={load} className="text-cyan hover:underline">Повторить</button>
                </div>
              )}
              {state === "ok" && card && (
                <button type="button" onClick={() => setOpen(card)} className="group block w-full text-left transition active:scale-[0.99]" aria-label={`Открыть карточку: ${card.event.name}`}>
                  <div className="transition group-hover:-translate-y-1 group-hover:rotate-[-0.6deg]">
                    <CardThumb design={card.event.config.card_design} event={{ name: card.event.name, tagline: card.event.config.tagline, logo: card.event.config.logo, accent: card.event.config.accent }} />
                  </div>
                  <div className="mt-2.5 flex items-baseline justify-between gap-2 px-0.5">
                    <b className="truncate font-display text-sm font-semibold">{card.event.name}</b>
                    <span className="shrink-0 text-xs text-ink3">{new Date(item.addedAt).toLocaleDateString("ru-RU", { day: "numeric", month: "short" })}</span>
                  </div>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {open && (
        <div role="dialog" aria-modal="true" aria-label={open.event.name} className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[#03050c]/90 p-4 backdrop-blur-md" onClick={(e) => e.target === e.currentTarget && setOpen(null)}>
          <button type="button" onClick={() => setOpen(null)} aria-label="Закрыть" className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full border border-line bg-card text-ink2 hover:text-ink">✕</button>
          <div className="w-full max-w-[560px]">
            <Card3D
              design={open.event.config.card_design}
              event={{ name: open.event.name, tagline: open.event.config.tagline, logo: open.event.config.logo, accent: open.event.config.accent }}
              person={{ name: open.participant.name, role: open.participant.role, number: open.code, code: open.code, qrUrl: `${origin}/c/${open.code}` }}
              size="lg"
            />
          </div>
          <p className="text-xs text-ink3">Потяните, чтобы повернуть · нажмите, чтобы перевернуть</p>
          <div className="flex items-center gap-3 text-sm">
            <Link href={`/c/${open.code}`} className="btn-accent rounded-xl px-4 py-2">Открыть страницу карты</Link>
            <button type="button" onClick={() => { removeFromCollection(open.code); setOpen(null); load(); }} className="rounded-xl border border-line px-4 py-2 text-ink3 hover:text-ink">Убрать из коллекции</button>
          </div>
        </div>
      )}
    </div>
  );
}
