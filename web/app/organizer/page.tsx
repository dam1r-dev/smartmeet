"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, createEvent, setAdminToken } from "@/lib/api";
import { Logo } from "@/components/ui";

// Создание событий — по заявке: форма на лендинге, ключ платформы только у владельца
const APPLY_URL = "https://dam1r-dev.github.io/smartmeet/#apply";

const PERKS = [
  ["Свой стиль", "Цвет, логотип и один из трёх дизайнов ленты"],
  ["Сценарий подбора", "Хакатон, ярмарка вакансий или конференция"],
  ["Своя анкета", "До 8 вопросов, которые увидят участники"],
];

export default function OrganizerPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    const s = slug.trim().toLowerCase();
    if (!n) return setError("Введите название события");
    if (s && !/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(s)) return setError("Адрес: латиница, цифры и дефисы, от 3 до 40 символов");
    setBusy(true);
    setError("");
    try {
      const ev = await createEvent(n, s || undefined, key.trim() || undefined);
      setAdminToken(ev.slug, ev.admin_token);
      router.push(`/e/${ev.slug}/admin`);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 409 ? "Такой адрес уже занят, выберите другой"
        : err instanceof ApiError && err.status === 403 ? "Неверный ключ доступа. События создаются по заявке — ссылка ниже."
        : err instanceof Error ? err.message : "Ошибка",
      );
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-8 py-10">
      <div className="text-center">
        <Link href="/"><Logo size="text-2xl" /></Link>
        <h1 className="mt-6 font-display text-3xl font-semibold leading-tight">Создайте событие и настройте под себя</h1>
        <p className="mx-auto mt-3 max-w-sm text-sm text-ink3">
          События подключаются по заявке. <a href={APPLY_URL} className="text-cyan hover:underline">Оставьте заявку</a> — мы проверим её и пришлём ссылку на панель организатора.
        </p>
      </div>

      <form onSubmit={submit} className="neon-card space-y-4 p-6" noValidate>
        <div>
          <label htmlFor="name" className="mb-1 block text-sm text-ink2">Название события</label>
          <input id="name" className="field" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} placeholder="AI Hackathon Almaty" autoFocus />
        </div>
        <div>
          <label htmlFor="slug" className="mb-1 block text-sm text-ink2">Адрес <span className="text-ink3">(необязательно)</span></label>
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-sm text-ink3">/e/</span>
            <input id="slug" className="field" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="ai-hack-almaty" autoCapitalize="none" autoCorrect="off" />
          </div>
        </div>
        <div>
          <label htmlFor="key" className="mb-1 block text-sm text-ink2">Ключ доступа</label>
          <input id="key" type="password" className="field" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Выдаётся после одобрения заявки" autoComplete="off" />
        </div>
        {error && <p role="alert" className="rounded-xl border border-[#7A1E2E] bg-[#2A0E16] p-3 text-sm text-[#FF9AA8]">{error}</p>}
        <button type="submit" disabled={busy || !name.trim() || !key.trim()} className="btn-accent w-full rounded-xl py-3.5 text-base">
          {busy ? "Создаём…" : "Создать событие"}
        </button>
        <p className="text-center text-xs text-ink3">
          Нет ключа? <a href={APPLY_URL} className="text-cyan hover:underline">Подать заявку</a> · Уже есть событие? <Link href="/e/demo/admin" className="text-cyan hover:underline">Открыть демо-кабинет</Link>
        </p>
      </form>

      <ul className="grid gap-3 sm:grid-cols-3">
        {PERKS.map(([t, d]) => (
          <li key={t} className="rounded-2xl border border-line bg-card/60 p-4">
            <div className="font-display text-sm font-semibold">{t}</div>
            <div className="mt-1 text-xs text-ink3">{d}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
