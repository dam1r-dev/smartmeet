"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { addToCollection } from "@/lib/collection";
import { ApiError, clearToken, getEvent, getMyProfile, getToken, joinEvent, putAvatar, setToken, telegramLoginUrl, type EventInfo, type JoinRequest } from "@/lib/api";
import { ErrorBox, Logo, Spinner } from "@/components/ui";
import { ProfileForm } from "@/components/ProfileForm";
import { ThemeScope } from "@/components/ThemeScope";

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

  const [registered, setRegistered] = useState(false);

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
    const token = getToken(slug);
    if (token) {
      const card = cardParam();
      if (card) {
        router.replace(`/c/${card}`);
        return;
      }
      // уже зарегистрирован на этом событии: не создаём дубликат, предлагаем открыть ленту или править анкету.
      // Токен проверяем: если анкету удалили (очистка события), он устарел — забываем его и показываем форму.
      getMyProfile(slug, token)
        .then(() => setRegistered(true))
        .catch((e) => {
          if (e instanceof ApiError && e.status === 401) clearToken(slug);
          else setRegistered(true);
        });
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  async function join(body: JoinRequest, avatar?: string | null) {
    const res = await joinEvent(slug, body);
    setToken(slug, res.token);
    if (avatar) await putAvatar(res.token, avatar).catch(() => {}); // фото необязательно: сбой не ломает регистрацию
    if (res.card_code) addToCollection({ code: res.card_code, slug, eventName: event?.name ?? slug });
    const card = cardParam();
    router.push(card ? `/c/${card}` : `/e/${slug}/feed`);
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


  const loginUrl = telegramLoginUrl(event.telegram_bot, slug);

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
        <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm"><Link href={`/e/${slug}/hub`} className="text-cyan hover:underline">О событии и программа</Link><Link href={`/e/${slug}/browse`} className="text-cyan hover:underline">👀 Посмотреть участников без регистрации</Link></div>
        {!registered && loginUrl && (
          <p className="mt-2 text-xs text-ink3">
            Уже регистрировались на другом устройстве?{" "}
            <a href={loginUrl} target="_blank" rel="noopener noreferrer" className="text-cyan hover:underline">Войти через Telegram</a>
            <br />Работает, если вы подключали уведомления в Telegram
          </p>
        )}
      </header>

      {registered ? (
        <div className="neon-card space-y-4 p-5 text-center">
          <p className="font-display text-lg font-semibold">Вы уже зарегистрированы</p>
          <p className="text-sm text-ink2">На этом событии у вас уже есть анкета. Можно открыть ленту или поправить анкету.</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link href={`/e/${slug}/feed`} className="btn-accent rounded-xl px-5 py-3 text-sm">Открыть ленту</Link>
            <Link href={`/e/${slug}/profile`} className="btn-ghost rounded-xl px-5 py-3 text-sm">Редактировать анкету</Link>
          </div>
        </div>
      ) : (
        <ProfileForm event={event} mode="join" submitLabel="Найти людей" busyLabel="Подбираем людей…" onSubmit={join} />
      )}
    </ThemeScope>
  );
}
