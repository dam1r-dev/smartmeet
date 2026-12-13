"use client";
import { useState } from "react";
import { disconnectTelegram, getToken, type MeResponse } from "@/lib/api";

/** Подключение Telegram-уведомлений о мэтчах. Без ссылки на бота (демо, бот выключен) ничего не рисует. */
export function TelegramConnect({ me, variant = "plain", slug }: { me: MeResponse | null; variant?: "plain" | "onTheme"; slug?: string }) {
  const [off, setOff] = useState(false);
  if (!me?.telegram_link) return null;
  const wrap = variant === "onTheme" ? "flex justify-end px-4 pb-2" : "flex";
  async function disconnect() {
    if (!slug || !window.confirm("Отключить Telegram-уведомления о мэтчах?")) return;
    const token = getToken(slug);
    if (!token) return;
    try {
      await disconnectTelegram(token);
      setOff(true);
    } catch {
      window.alert("Не удалось отключить. Попробуйте ещё раз.");
    }
  }
  if (me.telegram_connected && !off) {
    return (
      <div className={wrap}>
        <span className={`text-xs ${variant === "onTheme" ? "text-white/70" : "text-ink3"}`}>
          Telegram подключён ✓
          {slug && <button type="button" onClick={disconnect} className="ml-2 underline hover:no-underline">Отключить</button>}
          <span className="mt-0.5 block opacity-80">Сменили телефон? Напишите боту /login</span>
        </span>
      </div>
    );
  }
  if (off) {
    return (
      <div className={wrap}>
        <span className={`text-xs ${variant === "onTheme" ? "text-white/70" : "text-ink3"}`}>Telegram отключён. Чтобы подключить снова, обновите страницу.</span>
      </div>
    );
  }
  const cls =
    variant === "onTheme"
      ? "inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-2 text-[13px] font-semibold text-white backdrop-blur transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      : "btn-ghost inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm";
  return (
    <div className={wrap}>
      <a href={me.telegram_link} target="_blank" rel="noopener noreferrer" className={cls}>
        🔔 Получать мэтчи в Telegram
      </a>
      <span className={`ml-3 self-center text-xs ${variant === "onTheme" ? "text-white/70" : "text-ink3"}`}>
        Подключите — и сможете войти в анкету с любого устройства
      </span>
    </div>
  );
}
