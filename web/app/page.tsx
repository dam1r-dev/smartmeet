"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Card3D } from "@/components/card3d/Card3DLazy";
import type { CardEvent, CardPerson } from "@/components/card3d/cardTexture";
import { Logo } from "@/components/ui";
import type { CardDesign, CardMaterial } from "@/lib/api";
import { CARD_MATERIALS, CARD_MATERIAL_LABEL, CARD_MATERIAL_SWATCH, DEFAULT_CARD_DESIGN } from "@/lib/config";
import { useOrigin } from "@/lib/useOrigin";

const DEMO_DESIGN: CardDesign = {
  ...DEFAULT_CARD_DESIGN,
  material: "holo",
  base: "#0d1b3a",
  title: "AI Hackathon",
  subtitle: "Almaty · 14.12",
};
const DEMO_EVENT: CardEvent = { name: "SmartMeet Demo", tagline: "AI Hackathon Almaty", logo: null, accent: "#22e4ff" };

export default function Home() {
  const router = useRouter();
  const origin = useOrigin();
  const [code, setCode] = useState("");
  const [material, setMaterial] = useState<CardMaterial>("holo");
  const design = useMemo(() => ({ ...DEMO_DESIGN, material }), [material]);
  const person = useMemo<CardPerson>(
    () => ({ name: "Алия Нурбекова", role: "Data Scientist", number: 14, code: "DEMO2025", qrUrl: `${origin || "https://smartmeet.app"}/c/DEMO2025` }),
    [origin],
  );

  function go(e: React.FormEvent) {
    e.preventDefault();
    const slug = code.trim().toLowerCase();
    if (slug) router.push(`/e/${encodeURIComponent(slug)}`);
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between">
        <Logo size="text-2xl" />
        <nav className="flex items-center gap-2 text-sm">
          <Link href="/cards" className="rounded-full border border-line px-3.5 py-1.5 text-ink2 transition hover:border-blue hover:text-ink">
            Мои карточки
          </Link>
          <Link href="/organizer" className="hidden rounded-full border border-line px-3.5 py-1.5 text-ink2 transition hover:border-blue hover:text-ink sm:inline-block">
            Для организаторов
          </Link>
        </nav>
      </header>

      <section className="grid flex-1 items-center gap-6 py-8 lg:grid-cols-[1fr_1.05fr] lg:gap-10 lg:py-12">
        <div className="order-2 lg:order-1">
          <div className="mb-5 inline-block rounded-full border border-line bg-card px-3 py-1 text-xs text-ink3">Нетворкинг для IT-мероприятий</div>
          <h1 className="font-display text-[2.2rem] font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.4rem]">
            Карточка события.
            <span className="glow-text block">Приложи к телефону — откроется профиль.</span>
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-ink2">
            Каждому участнику — коллекционная NFC-карта в дизайне вашего события. А AI находит людей, с которыми действительно стоит познакомиться.
          </p>

          <form onSubmit={go} className="neon-card mt-7 max-w-md space-y-3 p-5">
            <label htmlFor="code" className="text-sm text-ink2">
              Код события
            </label>
            <input id="code" className="field" placeholder="например, kazit-5" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="none" autoCorrect="off" />
            <button type="submit" disabled={!code.trim()} className="btn-accent w-full rounded-xl py-3">
              Продолжить
            </button>
            <p className="text-center text-xs text-ink3">Код указан на QR-плакате мероприятия</p>
          </form>

          <div className="mt-5 flex flex-wrap items-center gap-3 text-sm">
            <Link href="/e/demo" className="text-cyan hover:underline">
              Демо-событие →
            </Link>
            <Link href="/organizer" className="rounded-full border border-line px-4 py-2 text-ink2 transition hover:border-blue hover:text-ink">
              Для организаторов
            </Link>
          </div>
        </div>

        <div className="order-1 lg:order-2">
          <div className="relative">
            <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 mx-auto max-w-[520px] rounded-full opacity-60 blur-3xl" style={{ background: "radial-gradient(closest-side, rgba(59,130,255,.35), rgba(34,228,255,.12) 55%, transparent)" }} />
            <Card3D design={design} event={DEMO_EVENT} person={person} size="lg" />
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-2" role="radiogroup" aria-label="Материал карты">
            {CARD_MATERIALS.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={material === m}
                onClick={() => setMaterial(m)}
                className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition ${material === m ? "border-cyan bg-[#0d1b4a] text-ink" : "border-line text-ink3 hover:border-blue hover:text-ink2"}`}
              >
                <span className="h-3.5 w-3.5 rounded-full ring-1 ring-white/30" style={{ background: CARD_MATERIAL_SWATCH[m] }} />
                {CARD_MATERIAL_LABEL[m]}
              </button>
            ))}
          </div>
          <p className="mt-3 text-center text-xs text-ink3">Потяните, чтобы повернуть · нажмите, чтобы перевернуть</p>
        </div>
      </section>
    </div>
  );
}
