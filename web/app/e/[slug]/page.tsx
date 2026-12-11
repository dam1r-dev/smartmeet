"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { addToCollection } from "@/lib/collection";
import { ApiError, GOAL_LABELS, getEvent, getToken, joinEvent, setToken, type EventInfo, type Goal } from "@/lib/api";
import { Chip, ErrorBox, Logo, Spinner } from "@/components/ui";
import { ThemeScope } from "@/components/ThemeScope";

const MAX_TAGS = 10;

/** Код карты из ?card=… (только безопасные символы), иначе null. */
function cardParam(): string | null {
  const c = new URLSearchParams(window.location.search).get("card");
  return c && /^[A-Za-z0-9]{4,16}$/.test(c) ? c : null;
}

export default function EventPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "notfound" | "error">("loading");
  const [errMsg, setErrMsg] = useState("");

  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [offer, setOffer] = useState("");
  const [seek, setSeek] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [goal, setGoal] = useState<Goal | "">("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [telegram, setTelegram] = useState("");
  const [linkedin, setLinkedin] = useState("");
  const [github, setGithub] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  function load() {
    setState("loading");
    getEvent(slug)
      .then((ev) => {
        setEvent(ev);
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
    if (getToken(slug)) {
      const card = cardParam();
      router.replace(card ? `/c/${card}` : `/e/${slug}/feed`);
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  function addTags(raw: string) {
    const parts = raw.split(",").map((s) => s.trim().slice(0, 40)).filter(Boolean);
    if (!parts.length) return;
    setTags((prev) => {
      const next = [...prev];
      for (const p of parts) if (next.length < MAX_TAGS && !next.some((t) => t.toLowerCase() === p.toLowerCase())) next.push(p);
      return next;
    });
    setTagInput("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    const n = name.trim(), r = role.trim(), o = offer.trim(), s = seek.trim();
    if (n.length < 1 || n.length > 60) er.name = "Имя: от 1 до 60 символов";
    if (r.length > 80) er.role = "Роль: не более 80 символов";
    if (o.length < 3 || o.length > 500) er.offer = "От 3 до 500 символов";
    if (s.length < 3 || s.length > 500) er.seek = "От 3 до 500 символов";
    const contacts = {
      ...(telegram.trim() && { telegram: telegram.trim() }),
      ...(linkedin.trim() && { linkedin: linkedin.trim() }),
      ...(github.trim() && { github: github.trim() }),
      ...(email.trim() && { email: email.trim() }),
    };
    if (!Object.keys(contacts).length) er.contacts = "Укажите хотя бы один контакт";
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) er.contacts = "Проверьте формат email";
    for (const f of event?.config.fields ?? []) {
      const v = (answers[f.id] ?? "").trim();
      if (f.required && !v) er[`a_${f.id}`] = "Обязательное поле";
      else if (v.length > 200) er[`a_${f.id}`] = "Не более 200 символов";
    }
    if (!consent) er.consent = "Нужно согласие на обработку данных";
    setErrors(er);
    setFormError("");
    if (Object.keys(er).length) return;

    // добавим недописанный тег
    const interests = tagInput.trim() ? [...tags, tagInput.trim().slice(0, 40)].slice(0, MAX_TAGS) : tags;
    setSubmitting(true);
    try {
      const cleanAnswers: Record<string, string> = {};
      for (const f of event?.config.fields ?? []) {
        const v = (answers[f.id] ?? "").trim();
        if (v) cleanAnswers[f.id] = v;
      }
      const res = await joinEvent(slug, { name: n, role: r, offer: o, seek: s, interests, goal: goal && event?.config.goals.includes(goal) ? goal : (event?.config.goals[0] ?? "networking"), answers: cleanAnswers, contacts });
      setToken(slug, res.token);
      if (res.card_code) addToCollection({ code: res.card_code, slug, eventName: event?.name ?? slug });
      const card = cardParam();
      router.push(card ? `/c/${card}` : `/e/${slug}/feed`);
    } catch (err) {
      setFormError(err instanceof ApiError && err.status === 422 ? "Проверьте заполнение полей" : err instanceof Error ? err.message : "Ошибка");
      setSubmitting(false);
    }
  }

  if (state === "loading") return <Spinner />;
  if (state === "notfound")
    return (
      <div className="flex flex-1 flex-col justify-center gap-5 text-center">
        <Logo />
        <ErrorBox message={`Событие «${slug}» не найдено. Проверьте код события или отсканируйте QR ещё раз.`} />
        <Link href="/" className="text-sm text-cyan hover:underline">
          ← Ввести другой код
        </Link>
      </div>
    );
  if (state === "error" || !event)
    return (
      <div className="flex flex-1 flex-col justify-center gap-5">
        <ErrorBox message={errMsg || "Ошибка загрузки"} onRetry={load} />
      </div>
    );

  const goals = event.config.goals;
  const activeGoal: Goal = goal && goals.includes(goal) ? goal : goals[0];
  const err = (k: string) => (errors[k] ? <p className="mt-1 text-xs text-[#FF7A8A]">{errors[k]}</p> : null);

  return (
    <ThemeScope config={event.config} className="space-y-5 pb-8">
      <header className="pt-2 text-center">
        {event.config.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={event.config.logo} alt="" className="mx-auto h-14 w-14 rounded-2xl object-cover" />
        ) : (
          <Logo size="text-2xl" />
        )}
        <p className="mt-4 text-xs uppercase tracking-widest text-ink3">Вы на событии</p>
        <h1 className="glow-text mt-1 font-display text-3xl font-bold leading-tight">{event.name}</h1>
        {event.config.tagline && <p className="mt-2 text-sm text-ink2">{event.config.tagline}</p>}
        <p className="mt-2 text-sm text-ink3">Участников: {event.participants_count}</p>
        <Link href={`/e/${slug}/hub`} className="mt-2 inline-block text-sm text-cyan hover:underline">О событии и программа</Link>
      </header>

      <form onSubmit={submit} className="neon-card space-y-4 p-5" noValidate>
        <h2 className="font-display text-lg font-semibold">Расскажите о себе</h2>

        <div>
          <label className="mb-1 block text-sm text-ink2" htmlFor="name">Имя</label>
          <input id="name" className="field" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Дамир" />
          {err("name")}
        </div>
        <div>
          <label className="mb-1 block text-sm text-ink2" htmlFor="role">Роль</label>
          <input id="role" className="field" value={role} maxLength={80} onChange={(e) => setRole(e.target.value)} placeholder="Frontend-разработчик" />
          {err("role")}
        </div>
        <div>
          <label className="mb-1 block text-sm text-ink2" htmlFor="offer">Чем могу быть полезен</label>
          <textarea id="offer" className="field min-h-20" value={offer} maxLength={500} onChange={(e) => setOffer(e.target.value)} placeholder="React, Next.js, дизайн интерфейсов" />
          {err("offer")}
        </div>
        <div>
          <label className="mb-1 block text-sm text-ink2" htmlFor="seek">Кого ищу</label>
          <textarea id="seek" className="field min-h-20" value={seek} maxLength={500} onChange={(e) => setSeek(e.target.value)} placeholder="ML-инженера в команду на хакатон" />
          {err("seek")}
        </div>
        <div>
          <label className="mb-1 block text-sm text-ink2" htmlFor="tags">Интересы ({tags.length}/{MAX_TAGS})</label>
          {tags.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <button type="button" key={t} onClick={() => setTags(tags.filter((x) => x !== t))} aria-label={`Удалить ${t}`}>
                  <Chip>{t} ×</Chip>
                </button>
              ))}
            </div>
          )}
          <input
            id="tags"
            className="field"
            value={tagInput}
            disabled={tags.length >= MAX_TAGS}
            maxLength={120}
            placeholder="AI, EdTech — через запятую или Enter"
            onChange={(e) => {
              const v = e.target.value;
              if (v.includes(",")) addTags(v);
              else setTagInput(v);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addTags(tagInput);
              }
            }}
            onBlur={() => addTags(tagInput)}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-ink2" htmlFor="goal">Цель на событии</label>
          <select id="goal" className="field" value={activeGoal} onChange={(e) => setGoal(e.target.value as Goal)}>
            {goals.map((g) => (
              <option key={g} value={g}>{GOAL_LABELS[g]}</option>
            ))}
          </select>
        </div>

        {event.config.fields.map((f) => (
          <div key={f.id}>
            <label className="mb-1 block text-sm text-ink2" htmlFor={`a_${f.id}`}>
              {f.label}
              {f.required && <span className="ml-1 text-[#FF7A8A]" aria-hidden="true">*</span>}
            </label>
            {f.type === "select" ? (
              <select id={`a_${f.id}`} className="field" value={answers[f.id] ?? ""} required={f.required} onChange={(e) => setAnswers({ ...answers, [f.id]: e.target.value })}>
                <option value="">Выберите…</option>
                {f.options.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            ) : (
              <input id={`a_${f.id}`} className="field" maxLength={200} value={answers[f.id] ?? ""} onChange={(e) => setAnswers({ ...answers, [f.id]: e.target.value })} />
            )}
            {err(`a_${f.id}`)}
          </div>
        ))}

        <fieldset className="space-y-3">
          <legend className="mb-1 text-sm text-ink2">Контакты (хотя бы один) — увидят только взаимные мэтчи</legend>
          <input className="field" aria-label="Telegram" placeholder="Telegram: @username" value={telegram} onChange={(e) => setTelegram(e.target.value)} />
          <input className="field" aria-label="LinkedIn" placeholder="LinkedIn: https://linkedin.com/in/…" value={linkedin} onChange={(e) => setLinkedin(e.target.value)} />
          <input className="field" aria-label="GitHub" placeholder="GitHub: username" value={github} onChange={(e) => setGithub(e.target.value)} />
          <input className="field" aria-label="Email" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          {err("contacts")}
        </fieldset>

        <div>
          <label className="flex items-start gap-3 text-sm text-ink2">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-(--cyan)" />
            <span>Согласен на обработку моих данных для подбора знакомств на этом событии</span>
          </label>
          {err("consent")}
        </div>

        {formError && <p className="rounded-xl border border-[#7A1E2E] bg-[#2A0E16] p-3 text-sm text-[#FF9AA8]">{formError}</p>}

        <button type="submit" disabled={submitting} className="btn-accent w-full rounded-xl py-3.5 text-base">
          {submitting ? "Подбираем людей…" : "Найти людей"}
        </button>
      </form>
    </ThemeScope>
  );
}
