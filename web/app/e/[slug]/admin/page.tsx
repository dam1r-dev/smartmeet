"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ApiError, DEMO, clearAdminToken, getAdmin, getAdminToken, setAdminToken, updateEvent,
  type AdminData, type EventConfig,
} from "@/lib/api";
import { validateConfig, withDefaults } from "@/lib/config";
import { Logo } from "@/components/ui";
import { AboutSection, AppearanceSection, CardDesignSection, CardsSection, FieldsSection, GallerySection, GoalsSection, Icons, ModulesSection, ParticipantsSection, ScenarioSection, WinnersSection, inputCls } from "@/components/admin/Sections";
import { PreviewPanel } from "@/components/admin/Preview";
import { HubBuilderSection, HubPagePreview, HubStyleSection } from "@/components/admin/HubBuilder";
import { MapEditor } from "@/components/admin/MapEditor";

type Phase = "checking" | "need-token" | "loading" | "ready" | "error";

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2.5">
      <div className="font-display text-xl font-semibold leading-none tabular-nums">{value}</div>
      <div className="mt-1 text-[11px] uppercase tracking-wider text-[#7d8bab]">{label}</div>
    </div>
  );
}

export default function AdminPage() {
  const { slug } = useParams<{ slug: string }>();
  const [phase, setPhase] = useState<Phase>("checking");
  const [authError, setAuthError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [tokenInput, setTokenInput] = useState("");

  const [data, setData] = useState<AdminData | null>(null);
  const [name, setName] = useState("");
  const [savedName, setSavedName] = useState("");
  const [draft, setDraft] = useState<EventConfig | null>(null);
  const [saved, setSaved] = useState<EventConfig | null>(null);

  const [saving, setSaving] = useState(false);
  const [saveErrors, setSaveErrors] = useState<string[]>([]);
  const [justSaved, setJustSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");
  const [asideTab, setAsideTab] = useState<"feed" | "page">("feed");
  const [pageRev, setPageRev] = useState(0);

  const load = useCallback(async () => {
    setPhase("loading");
    try {
      const d = await getAdmin(slug);
      const cfg = withDefaults(d.event.config);
      setData(d);
      setName(d.event.name);
      setSavedName(d.event.name);
      setDraft(cfg);
      setSaved(cfg);
      setPhase("ready");
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        clearAdminToken(slug);
        setAuthError(e.status === 403 ? "Неверный токен организатора" : "");
        setPhase("need-token");
      } else if (e instanceof ApiError && e.status === 404) {
        setLoadError(`Событие «${slug}» не найдено`);
        setPhase("error");
      } else {
        setLoadError(e instanceof Error ? e.message : "Ошибка загрузки");
        setPhase("error");
      }
    }
  }, [slug]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrigin(window.location.origin);
    // ссылка организатора: /e/{slug}/admin#token=... — токен сохраняется, а из адреса убирается
    const fromHash = new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (fromHash) {
      setAdminToken(slug, fromHash);
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    if (getAdminToken(slug)) load();
    else setPhase("need-token");
  }, [slug, load]);

  const dirty = useMemo(
    () => !!draft && !!saved && (JSON.stringify(draft) !== JSON.stringify(saved) || name.trim() !== savedName),
    [draft, saved, name, savedName],
  );
  const problems = useMemo(() => {
    if (!draft) return [];
    const p = validateConfig(draft);
    if (!name.trim()) p.unshift("Укажите название события");
    return p;
  }, [draft, name]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  function patch(p: Partial<EventConfig>) {
    setDraft((d) => (d ? { ...d, ...p } : d));
    setJustSaved(false);
    setSaveErrors([]);
  }

  async function save() {
    if (!draft || saving || problems.length) return;
    setSaving(true);
    setSaveErrors([]);
    const sent = draft;
    try {
      const ev = await updateEvent(slug, { name: name.trim(), config: sent });
      const cfg = withDefaults(ev.config);
      setSaved(cfg);
      setSavedName(ev.name);
      setName((n) => (n.trim() === name.trim() ? ev.name : n));
      setDraft((d) => (d && JSON.stringify(d) === JSON.stringify(sent) ? cfg : d));
      setData((d) => (d ? { ...d, event: ev } : d));
      setJustSaved(true);
      setPageRev((n) => n + 1);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        clearAdminToken(slug);
        setAuthError("Токен не подошёл, введите его снова");
        setPhase("need-token");
      } else if (e instanceof ApiError && e.status === 422) {
        setSaveErrors(e.details.length ? e.details : ["Сервер отклонил настройки. Проверьте поля."]);
      } else setSaveErrors([e instanceof Error ? e.message : "Не удалось сохранить"]);
    } finally {
      setSaving(false);
    }
  }

  function submitToken(e: React.FormEvent) {
    e.preventDefault();
    const t = tokenInput.trim();
    if (!t) return;
    setAdminToken(slug, t);
    setAuthError("");
    load();
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${origin}/e/${slug}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  }

  const onAuthError = useCallback(() => {
    clearAdminToken(slug);
    setAuthError("Сессия организатора истекла, введите токен снова");
    setPhase("need-token");
  }, [slug]);

  const shell = "min-h-screen text-white";

  if (phase === "checking" || phase === "loading")
    return (
      <div className={`${shell} grid flex-1 place-items-center`}>
        <div className="flex flex-col items-center gap-3 text-[#8d9ab8]">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/15 border-t-[#2f8cff]" />
          <span className="text-sm">Загружаем кабинет…</span>
        </div>
      </div>
    );

  if (phase === "need-token")
    return (
      <div className={`${shell} grid flex-1 place-items-center`}>
        <form onSubmit={submitToken} className="w-full max-w-sm space-y-4 rounded-3xl border border-white/10 bg-white/[0.04] p-7 shadow-2xl">
          <div className="text-center">
            <Logo size="text-xl" />
            <h1 className="mt-4 font-display text-2xl font-semibold">Кабинет организатора</h1>
            <p className="mt-1 text-sm text-[#8d9ab8]">Событие <b className="text-white">{slug}</b>. Введите токен, который вы получили при создании.</p>
          </div>
          <div>
            <label htmlFor="tok" className="mb-1.5 block text-sm text-[#c3cde2]">Токен организатора</label>
            <input id="tok" type="password" autoComplete="off" autoFocus className={inputCls} value={tokenInput} onChange={(e) => setTokenInput(e.target.value)} placeholder={DEMO ? "demo-admin" : "Вставьте токен"} />
            {authError && <p role="alert" className="mt-2 text-sm text-[#ff8a96]">{authError}</p>}
            {DEMO && <p className="mt-2 text-xs text-[#6d7a99]">Демо-режим: токен demo-admin</p>}
          </div>
          <button type="submit" disabled={!tokenInput.trim()} className="w-full rounded-xl bg-[#2f8cff] py-3 font-semibold text-white shadow-[0_8px_30px_rgba(47,140,255,0.4)] transition hover:brightness-110 disabled:opacity-50">Войти</button>
          <p className="text-center text-xs text-[#6d7a99]"><Link href="/organizer" className="hover:text-white hover:underline">Создать новое событие</Link></p>
        </form>
      </div>
    );

  if (phase === "error" || !data || !draft)
    return (
      <div className={`${shell} grid flex-1 place-items-center`}>
        <div className="max-w-sm space-y-4 text-center">
          <p className="text-[#c3cde2]">{loadError || "Ошибка загрузки"}</p>
          <div className="flex justify-center gap-3">
            <button onClick={load} className="rounded-xl border border-white/15 px-4 py-2 text-sm hover:bg-white/5">Повторить</button>
            <Link href="/organizer" className="rounded-xl bg-[#2f8cff] px-4 py-2 text-sm font-semibold">Создать событие</Link>
          </div>
        </div>
      </div>
    );

  const lockedIds = new Set((saved?.fields ?? []).map((f) => f.id));
  const link = `${origin || ""}/e/${slug}`;
  const saveDisabled = !dirty || saving || problems.length > 0;

  return (
    <div className={`${shell} space-y-6 pb-16`}>
      <header className="space-y-4 rounded-3xl border border-white/10 bg-white/[0.04] p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
          <Link href="/" aria-label="SmartMeet" className="hidden xl:block"><Logo size="text-xl" /></Link>
          <div className="min-w-[220px] flex-1">
            <label htmlFor="ename" className="sr-only">Название события</label>
            <input id="ename" value={name} maxLength={200} onChange={(e) => { setName(e.target.value); setJustSaved(false); }} className="w-full rounded-xl border border-transparent bg-transparent px-2 py-1 font-display text-2xl font-semibold outline-none transition hover:border-white/15 focus:border-[#2f8cff] focus:bg-black/30" />
            <div className="mt-1 flex items-center gap-2 px-2">
              <code className="min-w-0 truncate rounded-lg bg-black/30 px-2 py-1 text-xs text-[#9db2dd]">{link}</code>
              <button type="button" onClick={copyLink} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1 text-xs text-[#c3cde2] transition hover:border-white/30 hover:text-white">
                {Icons.copy}{copied ? "Скопировано" : "Копировать"}
              </button>
              <Link href={`/e/${slug}`} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs text-[#7db6ff] hover:underline">Открыть ↗</Link>
            </div>
          </div>
          <div className="flex gap-2.5">
            <Stat label="Участников" value={data.stats.participants} />
            <Stat label="Лайков" value={data.stats.likes} />
            <Stat label="Мэтчей" value={data.stats.matches} />
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right text-xs" aria-live="polite">
              {dirty ? (
                <span className="inline-flex items-center gap-1.5 text-[#ffc65c]"><span className="h-2 w-2 rounded-full bg-[#ffb020]" />Есть несохранённые изменения</span>
              ) : justSaved ? (
                <span className="text-[#4ade80]">Все изменения сохранены</span>
              ) : null}
            </div>
            <button
              type="button" onClick={save} disabled={saveDisabled}
              className={`min-w-[140px] rounded-xl px-5 py-3 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7db6ff] ${saveDisabled ? (justSaved && !dirty ? "bg-[#1fd1a5]/15 text-[#4ade80]" : "cursor-not-allowed bg-white/10 text-white/40") : "bg-[#2f8cff] text-white shadow-[0_8px_30px_rgba(47,140,255,0.45)] hover:brightness-110 active:scale-[0.98]"}`}
            >
              {saving ? "Сохраняем…" : justSaved && !dirty ? "Сохранено ✓" : "Сохранить"}
            </button>
          </div>
        </div>
        {(saveErrors.length > 0 || (dirty && problems.length > 0)) && (
          <ul role="alert" className="space-y-1 rounded-2xl border border-[#7A1E2E] bg-[#2A0E16] px-4 py-3 text-sm text-[#ff9aa8]">
            {(saveErrors.length ? saveErrors : problems).map((p, i) => <li key={i}>• {p}</li>)}
          </ul>
        )}
      </header>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_430px]">
        <div className="space-y-6">
          <AboutSection slug={slug} cfg={draft} patch={patch} />
          <HubBuilderSection slug={slug} cfg={draft} patch={patch} onAuthError={onAuthError} />
          <HubStyleSection cfg={draft} patch={patch} />
          <GallerySection slug={slug} onAuthError={onAuthError} />
          <MapEditor slug={slug} onAuthError={onAuthError} />
          <WinnersSection cfg={draft} patch={patch} />
          <AppearanceSection cfg={draft} patch={patch} />
          <CardDesignSection cfg={draft} patch={patch} eventName={name} />
          <ScenarioSection cfg={draft} patch={patch} />
          <GoalsSection cfg={draft} patch={patch} />
          <FieldsSection cfg={draft} patch={patch} lockedIds={lockedIds} />
          <ModulesSection cfg={draft} patch={patch} />
          <CardsSection slug={slug} cfg={draft} patch={patch} onAuthError={onAuthError} />
          <ParticipantsSection slug={slug} onAuthError={onAuthError} />
        </div>
        <aside className="min-w-0 lg:sticky lg:top-4" aria-label="Живое превью">
          <div role="tablist" aria-label="Превью" className="mb-3 flex gap-1 rounded-xl border border-white/10 bg-black/20 p-1">
            {([["feed", "Лента и карта"], ["page", "Страница события"]] as const).map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={asideTab === k} onClick={() => setAsideTab(k)} className={`flex-1 rounded-lg px-3 py-1.5 text-sm transition ${asideTab === k ? "bg-[#2f8cff] text-white" : "text-[#9db2dd] hover:text-white"}`}>{l}</button>
            ))}
          </div>
          {asideTab === "feed" ? (
            <PreviewPanel
              slug={slug}
              draft={draft}
              eventName={name}
              participants={data.participants}
              participantsCount={data.stats.participants}
              onAuthError={onAuthError}
            />
          ) : (
            <HubPagePreview slug={slug} rev={pageRev} />
          )}
        </aside>
      </div>
    </div>
  );
}
