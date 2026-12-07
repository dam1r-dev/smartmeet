"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/ui";

export default function Home() {
  const router = useRouter();
  const [code, setCode] = useState("");

  function go(e: React.FormEvent) {
    e.preventDefault();
    const slug = code.trim().toLowerCase();
    if (slug) router.push(`/e/${encodeURIComponent(slug)}`);
  }

  return (
    <div className="flex flex-1 flex-col justify-center gap-10 py-10">
      <div className="text-center">
        <div className="mb-6 inline-block rounded-full border border-line bg-card px-3 py-1 text-xs text-ink3">
          Нетворкинг для IT-мероприятий
        </div>
        <h1>
          <Logo size="text-5xl" />
        </h1>
        <p className="mx-auto mt-5 max-w-sm font-display text-xl leading-snug text-ink">
          AI находит на мероприятии людей, с которыми вам будет полезно познакомиться
        </p>
        <p className="mx-auto mt-3 max-w-xs text-sm text-ink3">
          Заполните профиль за минуту, получите 5 рекомендаций с объяснением, а при взаимном интересе — контакты.
        </p>
      </div>

      <form onSubmit={go} className="neon-card space-y-3 p-5">
        <label htmlFor="code" className="text-sm text-ink2">
          Код события
        </label>
        <input
          id="code"
          className="field"
          placeholder="например, kazit-5"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
        />
        <button type="submit" disabled={!code.trim()} className="btn-accent w-full rounded-xl py-3">
          Продолжить
        </button>
        <p className="text-center text-xs text-ink3">Код указан на QR-плакате мероприятия</p>
      </form>

      <div className="flex flex-col items-center gap-3 text-center">
        <Link href="/e/demo" className="text-sm text-cyan hover:underline">
          Демо-событие →
        </Link>
        <Link href="/organizer" className="rounded-full border border-line px-4 py-2 text-sm text-ink2 transition hover:border-blue hover:text-ink">
          Для организаторов
        </Link>
      </div>
    </div>
  );
}
