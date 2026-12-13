"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ApiError, getEvent, getMyProfile, loginWithTelegram, setCardCode, setToken, telegramLoginUrl, type EventInfo } from "@/lib/api";
import { Logo, Spinner } from "@/components/ui";
import { ThemeScope } from "@/components/ThemeScope";

/**
 * Вход по одноразовой ссылке из Telegram-бота: /e/{slug}/login#code=…
 * Код лежит во фрагменте URL (не попадает в логи сервера) и сразу убирается из адресной строки.
 */
export default function LoginPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  const [event, setEvent] = useState<EventInfo | null>(null);
  const started = useRef(false); // StrictMode запускает эффект дважды, а код читается из hash только один раз

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const m = /(?:^|[#&])code=([^&]+)/.exec(window.location.hash);
    const code = m ? decodeURIComponent(m[1]) : "";
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    getEvent(slug).then(setEvent).catch(() => {});
    if (!code) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMsg("В ссылке нет кода входа. Отправьте боту /login, чтобы получить новую.");
      setState("error");
      return;
    }
    loginWithTelegram(slug, code)
      .then(async (res) => {
        setToken(slug, res.token);
        setName(res.name);
        setState("ok");
        // код карты нужен для «моей карты»; сбой не мешает входу
        getMyProfile(slug, res.token).then((me) => me.card_code && setCardCode(slug, me.card_code)).catch(() => {});
        setTimeout(() => router.replace(`/e/${slug}/feed`), 1200);
      })
      .catch((e) => {
        setMsg(e instanceof ApiError || e instanceof Error ? e.message : "Не удалось войти. Попробуйте ещё раз.");
        setState("error");
      });
  }, [slug, router]);

  const botUrl = telegramLoginUrl(event?.telegram_bot, slug);
  const body =
    state === "loading" ? (
      <Spinner text="Входим…" />
    ) : state === "ok" ? (
      <div className="neon-card space-y-3 p-5 text-center">
        <p className="font-display text-lg font-semibold">Вы вошли как {name}</p>
        <p className="text-sm text-ink2">Открываем ленту…</p>
        <Link href={`/e/${slug}/feed`} className="btn-accent inline-block rounded-xl px-5 py-3 text-sm">Открыть ленту</Link>
      </div>
    ) : (
      <div className="neon-card space-y-4 p-5 text-center">
        <p className="font-display text-lg font-semibold">Не удалось войти</p>
        <p role="alert" className="text-sm text-ink2">{msg}</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          {botUrl && (
            <a href={botUrl} target="_blank" rel="noopener noreferrer" className="btn-accent rounded-xl px-5 py-3 text-sm">Открыть бота</a>
          )}
          <Link href={`/e/${slug}`} className="btn-ghost rounded-xl px-5 py-3 text-sm">Зарегистрироваться заново</Link>
        </div>
      </div>
    );

  const inner = (
    <div className="space-y-5 pt-6">
      <div className="text-center"><Logo size="text-2xl" /></div>
      {body}
    </div>
  );
  return event ? <ThemeScope config={event.config} className="pb-8">{inner}</ThemeScope> : <div className="pb-8">{inner}</div>;
}
