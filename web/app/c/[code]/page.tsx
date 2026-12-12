"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  ApiError, clearToken, getCard, getToken, sendLike,
  FORMAT_LABELS, LANG_LABELS, LEVEL_LABELS,
  type CardOut, type FormField, type Match, type Material, type PublicProfile,
} from "@/lib/api";
import { goalShort } from "@/lib/config";
import { addToCollection } from "@/lib/collection";
import { Card3D } from "@/components/card3d/Card3DLazy";
import { copyText } from "@/lib/clipboard";
import { useOrigin } from "@/lib/useOrigin";
import { ContactLinks } from "@/components/ui";
import { ThemeScope } from "@/components/ThemeScope";
import { Avatar, AvatarFace } from "@/components/Avatar";
import { MatchOverlay } from "@/components/MatchOverlay";
import { MATERIAL_LABEL, MaterialIcon, safeUrl } from "@/components/MaterialIcon";
import "@/components/feed-themes.css";
import "@/components/card.css";

type Tab = "profile" | "materials" | "certificate";
const initial = (name: string) => (name.trim()[0] || "?").toUpperCase();

export default function CardPage() {
  const { code } = useParams<{ code: string }>();
  const [card, setCard] = useState<CardOut | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "notfound" | "error">("loading");
  const [errMsg, setErrMsg] = useState("");
  const [tab, setTab] = useState<Tab>("profile");
  const [matchOverlay, setMatchOverlay] = useState<Match | null>(null);
  const screenRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    setState("loading");
    getCard(code)
      .then((c) => {
        setCard(c);
        setState("ok");
      })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 404) setState("notfound");
        else {
          setErrMsg(e instanceof Error ? e.message : "Не удалось загрузить карту");
          setState("error");
        }
      });
  }, [code]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const [collected, setCollected] = useState(false);
  const origin = useOrigin();
  useEffect(() => {
    if (card?.relation === "self") {
      addToCollection({ code: card.code, slug: card.event.slug, eventName: card.event.name });
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCollected(true);
    }
  }, [card]);

  useEffect(() => {
    if (card) document.title = `${card.participant.name} · ${card.event.name}`;
  }, [card]);

  function tilt(e: React.PointerEvent) {
    const badge = screenRef.current?.querySelector<HTMLElement>(".badge");
    const inner = screenRef.current?.querySelector<HTMLElement>(".inner");
    if (!badge || !inner) return;
    const r = badge.getBoundingClientRect();
    const cx = Math.max(-0.4, Math.min(1.4, (e.clientX - r.left) / r.width));
    const cy = Math.max(-0.4, Math.min(1.4, (e.clientY - r.top) / r.height));
    badge.style.transform = `rotateY(${(cx - 0.5) * 22}deg) rotateX(${(0.5 - cy) * 22}deg)`;
    inner.style.setProperty("--mx", `${cx * 100}%`);
    inner.style.setProperty("--my", `${cy * 100}%`);
  }
  function untilt() {
    const badge = screenRef.current?.querySelector<HTMLElement>(".badge");
    if (badge) badge.style.transform = "";
  }

  const cfg = card?.event.config;
  const finished = cfg?.phase === "finished";
  const isSelf = card?.relation === "self";
  const tabs: { id: Tab; label: string }[] = [{ id: "profile", label: "Профиль" }];
  if (finished) {
    tabs.push({ id: "materials", label: "Материалы" });
    if (isSelf && cfg?.certificate.enabled) tabs.push({ id: "certificate", label: "Сертификат" });
  }
  const activeTab: Tab = tabs.some((t) => t.id === tab) ? tab : "profile";

  function onTabKey(e: React.KeyboardEvent) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const i = tabs.findIndex((t) => t.id === activeTab);
    const n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    setTab(n.id);
    requestAnimationFrame(() => document.getElementById(`tab-${n.id}`)?.focus());
  }

  return (
    <ThemeScope config={cfg} className="-mx-4 -my-6">
      <div ref={screenRef} className="sm-screen sm-c sm-card" onPointerMove={tilt} onPointerLeave={untilt}>
        {state === "loading" && <Skeleton />}
        {state === "notfound" && (
          <Notice
            title="Карта не найдена"
            text="Проверьте ссылку или отсканируйте QR-код на карте ещё раз. Возможно, карта относится к другому событию."
            action={<Link href="/" className="cta ghost">На главную</Link>}
          />
        )}
        {state === "error" && (
          <Notice
            title="Не удалось открыть карту"
            text={errMsg || "Проверьте соединение и попробуйте ещё раз."}
            action={<button type="button" className="cta" onClick={load}>Повторить</button>}
          />
        )}
        {state === "ok" && card && cfg && (
          <>
            <header className="ev">
              {cfg.logo ? <img className="lg" src={cfg.logo} alt="" /> : <div className="lg" aria-hidden="true">{initial(card.event.name)}</div>}
              <div style={{ minWidth: 0 }}>
                <b>{card.event.name}</b>
                {cfg.tagline && <span>{cfg.tagline}</span>}
              </div>
              {finished ? <span className="done">ЗАВЕРШЕНО</span> : <span className="live">● LIVE</span>}
            </header>

            <div className="relative z-[2] px-3 pt-3">
              <Card3D
                design={cfg.card_design}
                event={{ name: card.event.name, tagline: cfg.tagline, logo: cfg.logo, accent: cfg.accent }}
                person={{ name: card.participant.name, role: card.participant.role, number: card.code, code: card.code, qrUrl: `${origin}/c/${card.code}` }}
                size="md"
              />
              <p className="mt-1 text-center text-xs text-[#8ea2c8]">Потяните, чтобы повернуть · нажмите, чтобы перевернуть</p>
              <div className="mt-1.5 text-center">
                <Link href="/cards" className="text-xs text-[#9db2dd] underline decoration-dotted underline-offset-2 hover:text-white">
                  {collected ? "В коллекции ✓ · Мои карточки" : "Мои карточки"}
                </Link>
              </div>
            </div>

            {tabs.length > 1 && (
              <div className="tabbar" role="tablist" aria-label="Разделы карты" onKeyDown={onTabKey}>
                {tabs.map((t) => (
                  <button
                    key={t.id} id={`tab-${t.id}`} type="button" role="tab" aria-selected={activeTab === t.id}
                    aria-controls={`panel-${t.id}`} tabIndex={activeTab === t.id ? 0 : -1} onClick={() => setTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}

            <div role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={tabs.length > 1 ? `tab-${activeTab}` : undefined}>
              {activeTab === "profile" && (
                <ProfileTab
                  card={card}
                  onUpdate={(patch) => setCard((c) => (c ? { ...c, ...patch } : c))}
                  onMatch={setMatchOverlay}
                  onReload={load}
                />
              )}
              {activeTab === "materials" && <MaterialsTab items={card.materials} />}
              {activeTab === "certificate" && <CertificateTab code={card.code} title={cfg.certificate.title} />}
            </div>

            {matchOverlay && (
              <MatchOverlay match={matchOverlay} slug={card.event.slug} onClose={() => setMatchOverlay(null)} />
            )}
          </>
        )}
      </div>
    </ThemeScope>
  );
}

/* ---------------- профиль ---------------- */

function ProfileTab({ card, onUpdate, onMatch, onReload }: {
  card: CardOut;
  onUpdate: (p: Partial<CardOut>) => void;
  onMatch: (m: Match) => void;
  onReload: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const slug = card.event.slug;

  async function like() {
    const t = getToken(slug);
    if (!t) {
      onReload();
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const r = await sendLike(t, card.participant.id, "like");
      if (r.matched) {
        onUpdate({ relation: "matched", contacts: r.match.contacts });
        onMatch(r.match);
      } else onUpdate({ relation: "liked" });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        clearToken(slug);
        onUpdate({ relation: "anonymous" });
      } else setErr(e instanceof Error ? e.message : "Не удалось отправить запрос");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sm-swap">
      <ProfileSummary card={card} />
      {card.relation === "anonymous" && (
        <section className="panel" aria-label="Познакомиться">
          <div className="lead">Знакомство</div>
          <p>Зарегистрируйтесь на событии, чтобы познакомиться с {firstName(card.participant.name)}. Контакты откроются при взаимном интересе.</p>
          <Link className="cta" href={`/e/${slug}?card=${encodeURIComponent(card.code)}`}>Зарегистрироваться и познакомиться</Link>
        </section>
      )}
      {card.relation === "none" && (
        <section className="panel" aria-label="Познакомиться">
          <div className="lead">Знакомство</div>
          <p>Если {firstName(card.participant.name)} тоже отметит вас, контакты откроются у обоих.</p>
          <button type="button" className="cta" disabled={busy} onClick={like}>{busy ? "Отправляем…" : "Познакомиться →"}</button>
          {err && <p role="alert" className="err">{err}</p>}
        </section>
      )}
      {card.relation === "liked" && (
        <section className="panel state" aria-live="polite">
          <div className="dot" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
          </div>
          <div>
            <h3>Запрос отправлен</h3>
            <p>Ждём ответа от {firstName(card.participant.name)}. Если интерес взаимный, здесь появятся контакты.</p>
          </div>
        </section>
      )}
      {card.relation === "matched" && (
        <section className="panel">
          <div className="state ok" style={{ marginBottom: 12 }}>
            <div className="dot" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.2 4.2L19 7" /></svg>
            </div>
            <div>
              <h3>Взаимный мэтч</h3>
              <p>Вы оба хотите познакомиться. Контакты открыты.</p>
            </div>
          </div>
          <div className="unblur">{card.contacts ? <ContactLinks contacts={card.contacts} /> : null}</div>
        </section>
      )}
      {card.relation === "self" && <SelfBlocks card={card} />}
    </div>
  );
}

const firstName = (n: string) => n.trim().split(/\s+/)[0] || n;

function answerChips(p: PublicProfile, fields?: FormField[]) {
  return Object.entries(p.answers ?? {})
    .filter(([, v]) => v && String(v).trim())
    .map(([k, v]) => ({ key: k, value: String(v), label: fields?.find((f) => f.id === k)?.label ?? k }));
}

function ProfileSummary({ card }: { card: CardOut }) {
  const p = card.participant;
  const chip = "rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-[#c3d3f4]";
  const skillChip = "rounded-full border border-[var(--a)]/50 bg-[var(--a)]/15 px-2.5 py-1 text-[11px] font-medium text-white";
  const roleLine = [p.role, p.level ? LEVEL_LABELS[p.level] : null].filter(Boolean).join(" · ");
  const meta = [
    ...(p.languages ?? []).map((l) => LANG_LABELS[l] ?? l),
    p.work_format ? FORMAT_LABELS[p.work_format] : null,
  ].filter(Boolean);
  const answers = answerChips(p, card.event.config.fields);
  return (
    <section className="panel wide" aria-label={`Профиль: ${p.name}`}>
      {card.relation === "self" && <div className="mb-2 text-right text-[10px] tracking-wider text-[var(--a2)]">● ВАША КАРТА</div>}
      <div className="flex flex-col items-center text-center">
        <Avatar name={p.name} url={p.avatar_url} size={104} ring="var(--a)" />
        <h1 className="mt-3 max-w-full break-words font-display text-2xl font-semibold leading-tight">{p.name}</h1>
        {roleLine && <div className="mt-0.5 text-sm text-[#9db2dd]">{roleLine}</div>}
        <span className="mt-2 rounded-full bg-[var(--a)]/20 px-3 py-1 text-xs font-semibold text-[var(--a2)]">{goalShort(p)}</span>
        {p.bio && <p className="mt-3 max-w-[46ch] whitespace-pre-line text-sm leading-relaxed text-[#cfd9f1]">{p.bio}</p>}
        {meta.length > 0 && <div className="mt-2 text-xs text-[#8fa2cc]">{meta.join(" · ")}</div>}
      </div>
      {(p.offer || p.seek) && (
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {p.offer && (
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
              <div className="mb-1 text-[10px] font-semibold tracking-widest text-[var(--a2)]">ПРЕДЛАГАЕТ</div>
              <p className="text-sm leading-snug text-[#e4ebfb]">{p.offer}</p>
            </div>
          )}
          {p.seek && (
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
              <div className="mb-1 text-[10px] font-semibold tracking-widest text-[var(--a2)]">ИЩЕТ</div>
              <p className="text-sm leading-snug text-[#e4ebfb]">{p.seek}</p>
            </div>
          )}
        </div>
      )}
      {(p.skills?.length ?? 0) > 0 && (
        <div className="mt-4">
          <div className="mb-1.5 text-[10px] font-semibold tracking-widest text-[#7d8bab]">НАВЫКИ</div>
          <div className="flex flex-wrap gap-1.5">{p.skills!.map((t) => <span key={t} className={skillChip}>{t}</span>)}</div>
        </div>
      )}
      {(p.interests.length > 0 || answers.length > 0) && (
        <div className="mt-4">
          <div className="mb-1.5 text-[10px] font-semibold tracking-widest text-[#7d8bab]">ИНТЕРЕСЫ</div>
          <div className="flex flex-wrap gap-1.5">
            {p.interests.slice(0, 10).map((t) => <span key={t} className={chip}>#{t}</span>)}
            {answers.map((x) => (
              <span key={x.key} className={chip} title={x.label}>{x.label}: {x.value}</span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------------- своя карта: NFC + знакомства ---------------- */

function SelfBlocks({ card }: { card: CardOut }) {
  const origin = useOrigin();
  const url = `${origin}/c/${card.code}`;
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function copy() {
    if (await copyText(url)) {
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <>
      <section className="panel" aria-labelledby="nfc-h">
        <div className="lead">Это ваша карта</div>
        <h3 id="nfc-h">Записать на NFC-карту</h3>
        <p>Одна ссылка на метке открывает ваш профиль, а после события материалы и сертификат.</p>
        <div className="urlrow">
          <code aria-label="Ссылка на карту">{url}</code>
          <button type="button" onClick={copy} aria-live="polite">{copied ? "Скопировано ✓" : "Копировать"}</button>
        </div>
        <ol className="steps">
          <li><span>Установите приложение <b>NFC Tools</b> (iOS или Android).</span></li>
          <li><span>Откройте <b>Запись → Добавить запись → URL</b> и вставьте скопированную ссылку.</span></li>
          <li><span>Нажмите <b>Записать</b> и поднесите NFC-карту к телефону.</span></li>
        </ol>
      </section>

      <section className="panel wide" aria-labelledby="mm-h">
        <div className="lead">Контакты</div>
        <h3 id="mm-h">Мои знакомства</h3>
        {card.matches.length === 0 ? (
          <>
            <p>Пока нет взаимных знакомств. Отмечайте людей в ленте, и при взаимном интересе здесь появятся их контакты.</p>
            <Link className="cta ghost" href={`/e/${card.event.slug}/feed`}>Открыть ленту</Link>
          </>
        ) : (
          <ul className="mlist">
            {card.matches.map((m) => (
              <li key={m.participant.id}>
                <div className="who">
                  <i aria-hidden="true"><AvatarFace name={m.participant.name} url={m.participant.avatar_url} /></i>
                  <div style={{ minWidth: 0 }}>
                    <b>{m.participant.name}</b>
                    {m.participant.role && <span>{m.participant.role}</span>}
                  </div>
                </div>
                <ContactLinks contacts={m.contacts} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/* ---------------- материалы ---------------- */

function MaterialsTab({ items }: { items: Material[] }) {
  if (items.length === 0)
    return (
      <div className="empty sm-swap">
        <b>Материалы скоро появятся</b>
        Организаторы добавят фото, видео и презентации. Загляните позже.
      </div>
    );
  return (
    <ul className="mgrid sm-swap" style={{ listStyle: "none", margin: "0 auto" }}>
      {items.map((m) => {
        const href = safeUrl(m.url);
        const body = (
          <>
            <div className="ico"><MaterialIcon kind={m.kind} /></div>
            <div style={{ minWidth: 0 }}>
              <div className="k">{MATERIAL_LABEL[m.kind]}</div>
              <b>{m.title}</b>
            </div>
            <svg className="go" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" /></svg>
          </>
        );
        return (
          <li key={m.id} style={{ display: "contents" }}>
            {href ? (
              <a className="mcard" href={href} target="_blank" rel="noopener noreferrer" aria-label={`${MATERIAL_LABEL[m.kind]}: ${m.title} (откроется в новой вкладке)`}>{body}</a>
            ) : (
              <div className="mcard">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* ---------------- сертификат ---------------- */

function CertificateTab({ code, title }: { code: string; title: string }) {
  return (
    <section className="panel sm-swap" style={{ marginTop: 22 }}>
      <div className="certbox">
        <div className="seal" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="9" r="5.5" /><path d="m8.5 13.5-1.5 7 5-2.5 5 2.5-1.5-7" /></svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <h3 style={{ overflowWrap: "anywhere" }}>{title}</h3>
          <p>Именной сертификат готов. Откройте и сохраните его в PDF.</p>
        </div>
      </div>
      <Link className="cta" href={`/c/${encodeURIComponent(code)}/certificate`}>Открыть сертификат</Link>
    </section>
  );
}

/* ---------------- состояния ---------------- */

function Notice({ title, text, action }: { title: string; text: string; action: React.ReactNode }) {
  const gid = useId();
  return (
    <div className="empty sm-swap" style={{ marginTop: 80 }} aria-labelledby={gid}>
      <div style={{ fontSize: 40, marginBottom: 10 }} aria-hidden="true">▣</div>
      <b id={gid} role="heading" aria-level={1}>{title}</b>
      <p style={{ margin: "0 0 4px", fontSize: 14, lineHeight: 1.5 }}>{text}</p>
      <div style={{ maxWidth: 260, margin: "0 auto" }}>{action}</div>
    </div>
  );
}

function Skeleton() {
  return (
    <div aria-busy="true" aria-label="Загружаем карту" role="status">
      <div className="ev">
        <div className="lg sk" />
        <div style={{ flex: 1 }}>
          <div className="sk" style={{ height: 14, width: "55%" }} />
          <div className="sk" style={{ height: 10, width: "35%", marginTop: 8 }} />
        </div>
      </div>
      <div className="lanyard" style={{ marginTop: 14, opacity: 0.5 }} />
      <div className="stage">
        <div className="badge" style={{ animation: "none", background: "rgba(255,255,255,0.08)" }}>
          <div className="inner">
            <div className="hole" />
            <div className="sk" style={{ height: 11, width: "45%" }} />
            <div className="sk" style={{ width: 70, height: 70, borderRadius: 18, margin: "14px 0 12px" }} />
            <div className="sk" style={{ height: 26, width: "70%" }} />
            <div className="sk" style={{ height: 13, width: "40%", marginTop: 10 }} />
            <div className="sk" style={{ height: 60, marginTop: 20 }} />
            <div style={{ display: "flex", gap: 10, marginTop: 16, alignItems: "flex-end" }}>
              <div style={{ flex: 1, display: "flex", gap: 6, flexWrap: "wrap" }}>
                <div className="sk" style={{ height: 22, width: 60 }} />
                <div className="sk" style={{ height: 22, width: 76 }} />
                <div className="sk" style={{ height: 22, width: 52 }} />
              </div>
              <div className="sk" style={{ width: 92, height: 92 }} />
            </div>
          </div>
        </div>
      </div>
      <div className="panel"><div className="sk" style={{ height: 52 }} /></div>
    </div>
  );
}
