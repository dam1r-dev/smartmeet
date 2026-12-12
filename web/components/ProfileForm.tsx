"use client";
import { useRef, useState } from "react";
import {
  ApiError, FORMAT_LABELS, GOAL_LABELS, LANG_LABELS, LEVEL_LABELS,
  type Contacts, type EventInfo, type Goal, type JoinRequest, type Level, type PublicProfile, type WorkFormat,
} from "@/lib/api";
import { INTEREST_SUGGESTIONS, SKILL_SUGGESTIONS } from "@/lib/config";
import { fileToAvatarDataUrl } from "@/lib/avatar";
import { Avatar } from "@/components/Avatar";
import { Chip } from "@/components/ui";

const MAX_TAGS = 10;
const MAX_SKILLS = 12;
const MAX_BIO = 280;
const LANGS = ["kk", "ru", "en"] as const;
const LEVELS = Object.keys(LEVEL_LABELS) as Level[];
const FORMATS = Object.keys(FORMAT_LABELS) as WorkFormat[];
const OTHER = "__other__"; // служебное значение <option> «Другое…»

export interface ProfileInitial {
  participant: PublicProfile;
  contacts: Contacts;
}

/** Теги с вводом и быстрым выбором: нажатие на подсказку добавляет/убирает тег. */
function TagPicker({ id, label, tags, setTags, max, maxLen, suggestions, placeholder }: {
  id: string; label: string; tags: string[]; setTags: (t: string[]) => void; max: number; maxLen: number; suggestions: string[]; placeholder: string;
}) {
  const [input, setInput] = useState("");
  const has = (t: string) => tags.some((x) => x.toLowerCase() === t.toLowerCase());
  function add(raw: string) {
    const parts = raw.split(",").map((x) => x.trim().slice(0, maxLen)).filter(Boolean);
    if (!parts.length) return;
    const next = [...tags];
    for (const t of parts) if (next.length < max && !next.some((x) => x.toLowerCase() === t.toLowerCase())) next.push(t);
    setTags(next);
    setInput("");
  }
  function toggle(t: string) {
    if (has(t)) setTags(tags.filter((x) => x.toLowerCase() !== t.toLowerCase()));
    else if (tags.length < max) setTags([...tags, t]);
  }
  const full = tags.length >= max;
  return (
    <div>
      <label className="mb-1 block text-sm text-ink2" htmlFor={id}>{label} ({tags.length}/{max})</label>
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
        id={id}
        className="field"
        value={input}
        disabled={full}
        maxLength={120}
        placeholder={placeholder}
        onChange={(e) => (e.target.value.includes(",") ? add(e.target.value) : setInput(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(input);
          }
        }}
        onBlur={() => add(input)}
      />
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`Быстрый выбор: ${label}`}>
        {suggestions.map((t) => {
          const on = has(t);
          return (
            <button
              type="button"
              key={t}
              aria-pressed={on}
              disabled={!on && full}
              onClick={() => toggle(t)}
              className={`rounded-full border px-2.5 py-1 text-xs transition ${on ? "border-cyan bg-cyan/15 text-cyan" : "border-line bg-[#0D1B4A] text-ink2 hover:border-cyan/50"} disabled:cursor-not-allowed disabled:opacity-40`}
            >
              {on ? "✓ " : "+ "}{t}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Точность подбора: чем больше полей заполнено, тем больше факторов участвует в проценте совпадения. */
export function completeness(f: { role: string; offer: string; seek: string; interests: number; skills: number; level: unknown; languages: number; format: unknown; bio: string; avatar: boolean }): number {
  let n = 5; // имя + цель есть всегда
  n += f.role.trim() ? 5 : 0;
  n += f.offer.trim().length >= 20 ? 15 : f.offer.trim() ? 8 : 0;
  n += f.seek.trim().length >= 20 ? 15 : f.seek.trim() ? 8 : 0;
  n += Math.min(f.interests, 3) * 4; // до 12
  n += f.level ? 10 : 0;
  n += Math.min(f.skills, 3) * 5; // до 15
  n += f.languages ? 5 : 0;
  n += f.format ? 5 : 0;
  n += f.bio.trim().length >= 20 ? 8 : 0;
  n += f.avatar ? 5 : 0;
  return Math.min(100, n);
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
  /** avatar: undefined — не менялась, string — новое фото (data URL), null — удалить */
  onSubmit: (body: JoinRequest, avatar?: string | null) => Promise<void>;
}) {
  const p = initial?.participant;
  const c = initial?.contacts;
  const [name, setName] = useState(p?.name ?? "");
  const [role, setRole] = useState(p?.role ?? "");
  const [offer, setOffer] = useState(p?.offer ?? "");
  const [seek, setSeek] = useState(p?.seek ?? "");
  const [tags, setTags] = useState<string[]>(p?.interests ?? []);
  const [skills, setSkills] = useState<string[]>(p?.skills ?? []);
  const [level, setLevel] = useState<Level | "">(p?.level ?? "");
  const [languages, setLanguages] = useState<string[]>(p?.languages ?? []);
  const [workFormat, setWorkFormat] = useState<WorkFormat | "">(p?.work_format ?? "");
  const [bio, setBio] = useState(p?.bio ?? "");
  // аватарка: shown — что показываем сейчас; change — что отправить (undefined = без изменений)
  const [avatarShown, setAvatarShown] = useState<string | null>(p?.avatar_url ?? null);
  const [avatarChange, setAvatarChange] = useState<string | null | undefined>(undefined);
  const [avatarErr, setAvatarErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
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

  async function pickAvatar(file: File | undefined) {
    if (!file) return;
    setAvatarErr("");
    try {
      const url = await fileToAvatarDataUrl(file);
      setAvatarShown(url);
      setAvatarChange(url);
    } catch (e) {
      setAvatarErr(e instanceof Error ? e.message : "Не удалось загрузить фото");
    }
    if (fileRef.current) fileRef.current.value = "";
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

    const interests = tags;
    setSubmitting(true);
    try {
      const cleanAnswers: Record<string, string> = {};
      for (const f of event.config.fields) {
        const v = (answers[f.id] ?? "").trim();
        if (v) cleanAnswers[f.id] = v;
      }
      await onSubmit({
        name: n, role: r, offer: o, seek: s, interests, goal: finalGoal, goal_text: finalGoal === "other" ? gt : null, answers: cleanAnswers, contacts,
        level: level || null, skills, languages, work_format: workFormat || null, bio: bio.trim() || null,
      }, avatarChange);
    } catch (err) {
      setFormError(err instanceof ApiError && err.status === 422 ? "Проверьте заполнение полей" : err instanceof Error ? err.message : "Ошибка");
    } finally {
      setSubmitting(false);
    }
  }


  const goals = event.config.goals;
  const activeGoal: Goal = goal && goals.includes(goal) ? goal : goals[0];
  const accuracy = completeness({ role, offer, seek, interests: tags.length, skills: skills.length, level, languages: languages.length, format: workFormat, bio, avatar: !!avatarShown });
  const err = (k: string) => (errors[k] ? <p className="mt-1 text-xs text-[#FF7A8A]">{errors[k]}</p> : null);

  return (
    <form onSubmit={submit} className="neon-card space-y-4 p-5" noValidate>
      <h2 className="font-display text-lg font-semibold">{mode === "edit" ? "Моя анкета" : "Расскажите о себе"}</h2>

      <div aria-label={`Точность подбора: ${accuracy}%`}>
        <div className="mb-1 flex items-center justify-between text-xs text-ink2">
          <span>Точность подбора</span>
          <b className="text-cyan">{accuracy}%</b>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-[#0D1B4A]" role="progressbar" aria-valuenow={accuracy} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-cyan transition-all duration-500" style={{ width: `${accuracy}%` }} />
        </div>
        <p className="mt-1 text-[11px] text-ink3">Чем больше расскажете о себе, тем честнее процент совпадения.</p>
      </div>

      <div className="flex items-center gap-4">
        <Avatar name={name || "?"} url={avatarShown} size={72} ring="var(--cyan)" />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-ink2">Фото профиля</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <button type="button" className="btn-ghost rounded-lg px-3 py-1.5 text-xs" onClick={() => fileRef.current?.click()}>
              {avatarShown ? "Заменить" : "Загрузить фото"}
            </button>
            {avatarShown && (
              <button type="button" className="btn-ghost rounded-lg px-3 py-1.5 text-xs" onClick={() => { setAvatarShown(null); setAvatarChange(p?.avatar_url ? null : undefined); }}>
                Удалить
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Выбрать фото" onChange={(e) => pickAvatar(e.target.files?.[0])} />
          {avatarErr && <p className="mt-1 text-xs text-[#FF7A8A]">{avatarErr}</p>}
        </div>
      </div>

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
      <TagPicker id="tags" label="Интересы" tags={tags} setTags={setTags} max={MAX_TAGS} maxLen={40} suggestions={INTEREST_SUGGESTIONS} placeholder="AI, EdTech — через запятую или Enter" />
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

      <section className="space-y-4 rounded-2xl border border-line p-4" aria-labelledby="more-h">
        <div>
          <h3 id="more-h" className="font-display text-base font-semibold">Подробнее о себе</h3>
          <p className="text-xs text-ink3">Необязательно, но повышает точность подбора.</p>
        </div>
        <div>
          <label className="mb-1 block text-sm text-ink2" htmlFor="level">Уровень</label>
          <select id="level" className="field" value={level} onChange={(e) => setLevel(e.target.value as Level | "")}>
            <option value="">Не указывать</option>
            {LEVELS.map((l) => (
              <option key={l} value={l}>{LEVEL_LABELS[l]}</option>
            ))}
          </select>
        </div>
        <TagPicker id="skills" label="Навыки" tags={skills} setTags={setSkills} max={MAX_SKILLS} maxLen={30} suggestions={SKILL_SUGGESTIONS} placeholder="Python, Figma — через запятую или Enter" />
        <div>
          <p className="mb-1 text-sm text-ink2">Языки общения</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Языки общения">
            {LANGS.map((l) => {
              const on = languages.includes(l);
              return (
                <button
                  type="button" key={l} aria-pressed={on}
                  onClick={() => setLanguages(on ? languages.filter((x) => x !== l) : [...languages, l].slice(0, 5))}
                  className={`rounded-full border px-3.5 py-1.5 text-sm transition ${on ? "border-cyan bg-cyan/15 text-cyan" : "border-line bg-[#0D1B4A] text-ink2 hover:border-cyan/50"}`}
                >
                  {LANG_LABELS[l]}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <p className="mb-1 text-sm text-ink2">Формат работы</p>
          <div className="grid grid-cols-3 overflow-hidden rounded-xl border border-line" role="radiogroup" aria-label="Формат работы">
            {FORMATS.map((f) => {
              const on = workFormat === f;
              return (
                <button
                  type="button" key={f} role="radio" aria-checked={on}
                  onClick={() => setWorkFormat(on ? "" : f)}
                  className={`py-2 text-sm transition ${on ? "bg-cyan/20 font-semibold text-cyan" : "bg-[#0D1B4A] text-ink2 hover:text-ink"}`}
                >
                  {FORMAT_LABELS[f]}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <label className="mb-1 flex items-baseline justify-between text-sm text-ink2" htmlFor="bio">
            <span>О себе</span>
            <span className="text-xs text-ink3">{bio.length}/{MAX_BIO}</span>
          </label>
          <textarea id="bio" className="field min-h-20" value={bio} maxLength={MAX_BIO} onChange={(e) => setBio(e.target.value)} placeholder="Пара слов о том, чем живёте и что вас вдохновляет" />
        </div>
      </section>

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
            <span>
              Согласен на обработку моих данных для подбора знакомств на этом событии.
              <span className="mt-1 block text-xs text-ink3">Имя, роль, цель, интересы и аватар видны другим посетителям страницы события, а взаимные мэтчи и отметка локации — на карте мероприятия (себя можно скрыть). Контакты открываются только при взаимном лайке.</span>
            </span>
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
