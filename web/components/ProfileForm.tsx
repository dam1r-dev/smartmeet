"use client";
import { useState } from "react";
import { ApiError, GOAL_LABELS, type Contacts, type EventInfo, type Goal, type JoinRequest, type PublicProfile } from "@/lib/api";
import { Chip } from "@/components/ui";

const MAX_TAGS = 10;
const OTHER = "__other__"; // служебное значение <option> «Другое…»

export interface ProfileInitial {
  participant: PublicProfile;
  contacts: Contacts;
}

/** Анкета участника: общая форма для регистрации (mode="join") и редактирования (mode="edit"). */
export function ProfileForm({
  event,
  mode,
  initial,
  submitLabel,
  busyLabel,
  onSubmit,
}: {
  event: EventInfo;
  mode: "join" | "edit";
  initial?: ProfileInitial;
  submitLabel: string;
  busyLabel: string;
  onSubmit: (body: JoinRequest) => Promise<void>;
}) {
  const p = initial?.participant;
  const c = initial?.contacts;
  const [name, setName] = useState(p?.name ?? "");
  const [role, setRole] = useState(p?.role ?? "");
  const [offer, setOffer] = useState(p?.offer ?? "");
  const [seek, setSeek] = useState(p?.seek ?? "");
  const [tags, setTags] = useState<string[]>(p?.interests ?? []);
  const [tagInput, setTagInput] = useState("");
  const [goal, setGoal] = useState<Goal | "">(p?.goal ?? "");
  const [goalText, setGoalText] = useState(p?.goal_text ?? "");
  const [answers, setAnswers] = useState<Record<string, string>>(p?.answers ?? {});
  // select-поля, где выбрано «Другое…» (значение вне списка вариантов тоже считается своим)
  const [otherOn, setOtherOn] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const f of event.config.fields) {
      const v = (p?.answers ?? {})[f.id];
      if (f.type === "select" && f.allow_other !== false && v && !f.options.includes(v)) init[f.id] = true;
    }
    return init;
  });
  const [telegram, setTelegram] = useState(c?.telegram ?? "");
  const [linkedin, setLinkedin] = useState(c?.linkedin ?? "");
  const [github, setGithub] = useState(c?.github ?? "");
  const [email, setEmail] = useState(c?.email ?? "");
  const [consent, setConsent] = useState(mode === "edit");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  function addTags(raw: string) {
    const parts = raw.split(",").map((s) => s.trim().slice(0, 40)).filter(Boolean);
    if (!parts.length) return;
    setTags((prev) => {
      const next = [...prev];
      for (const t of parts) if (next.length < MAX_TAGS && !next.some((x) => x.toLowerCase() === t.toLowerCase())) next.push(t);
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
    const finalGoal: Goal = goal && event.config.goals.includes(goal) ? goal : (event.config.goals[0] ?? "networking");
    const gt = goalText.trim();
    if (finalGoal === "other" && !gt) er.goal_text = "Впишите свою цель";
    for (const f of event.config.fields) {
      const v = (answers[f.id] ?? "").trim();
      const lim = f.type === "select" ? 80 : 200;
      if (f.required && !v) er[`a_${f.id}`] = "Обязательное поле";
      else if (v.length > lim) er[`a_${f.id}`] = `Не более ${lim} символов`;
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
      for (const f of event.config.fields) {
        const v = (answers[f.id] ?? "").trim();
        if (v) cleanAnswers[f.id] = v;
      }
      await onSubmit({ name: n, role: r, offer: o, seek: s, interests, goal: finalGoal, goal_text: finalGoal === "other" ? gt : null, answers: cleanAnswers, contacts });
    } catch (err) {
      setFormError(err instanceof ApiError && err.status === 422 ? "Проверьте заполнение полей" : err instanceof Error ? err.message : "Ошибка");
    } finally {
      setSubmitting(false);
    }
  }


  const goals = event.config.goals;
  const activeGoal: Goal = goal && goals.includes(goal) ? goal : goals[0];
  const err = (k: string) => (errors[k] ? <p className="mt-1 text-xs text-[#FF7A8A]">{errors[k]}</p> : null);

  return (
    <form onSubmit={submit} className="neon-card space-y-4 p-5" noValidate>
      <h2 className="font-display text-lg font-semibold">{mode === "edit" ? "Моя анкета" : "Расскажите о себе"}</h2>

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
        {activeGoal === "other" && (
          <div className="mt-2">
            <label className="mb-1 block text-sm text-ink2" htmlFor="goal_text">Ваша цель</label>
            <input id="goal_text" className="field" maxLength={80} required value={goalText} onChange={(e) => setGoalText(e.target.value)} placeholder="Например: найти соавтора для книги" />
            {err("goal_text")}
          </div>
        )}
      </div>

      {event.config.fields.map((f) => (
        <div key={f.id}>
          <label className="mb-1 block text-sm text-ink2" htmlFor={`a_${f.id}`}>
            {f.label}
            {f.required && <span className="ml-1 text-[#FF7A8A]" aria-hidden="true">*</span>}
          </label>
          {f.type === "select" ? (
            <>
              <select
                id={`a_${f.id}`}
                className="field"
                value={otherOn[f.id] ? OTHER : (answers[f.id] ?? "")}
                required={f.required}
                onChange={(e) => {
                  if (e.target.value === OTHER) {
                    setOtherOn({ ...otherOn, [f.id]: true });
                    setAnswers({ ...answers, [f.id]: f.options.includes(answers[f.id] ?? "") ? "" : (answers[f.id] ?? "") });
                  } else {
                    setOtherOn({ ...otherOn, [f.id]: false });
                    setAnswers({ ...answers, [f.id]: e.target.value });
                  }
                }}
              >
                <option value="">Выберите…</option>
                {f.options.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
                {f.allow_other !== false && <option value={OTHER}>Другое…</option>}
              </select>
              {f.allow_other !== false && otherOn[f.id] && (
                <input className="field mt-2" aria-label={`${f.label}: свой вариант`} maxLength={80} placeholder="Впишите свой вариант" value={answers[f.id] ?? ""} onChange={(e) => setAnswers({ ...answers, [f.id]: e.target.value })} />
              )}
            </>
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

      {mode === "join" && (
        <div>
          <label className="flex items-start gap-3 text-sm text-ink2">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-(--cyan)" />
            <span>Согласен на обработку моих данных для подбора знакомств на этом событии</span>
          </label>
          {err("consent")}
        </div>

      )}

      {formError && <p className="rounded-xl border border-[#7A1E2E] bg-[#2A0E16] p-3 text-sm text-[#FF9AA8]">{formError}</p>}

      <button type="submit" disabled={submitting} className="btn-accent w-full rounded-xl py-3.5 text-base">
        {submitting ? busyLabel : submitLabel}
      </button>
    </form>
  );
}
