import type { MeResponse } from "@/lib/api";

/** Подключение Telegram-уведомлений о мэтчах. Без ссылки на бота (демо, бот выключен) ничего не рисует. */
export function TelegramConnect({ me, variant = "plain" }: { me: MeResponse | null; variant?: "plain" | "onTheme" }) {
  if (!me?.telegram_link) return null;
  const wrap = variant === "onTheme" ? "flex justify-end px-4 pb-2" : "flex";
  if (me.telegram_connected) {
    return (
      <div className={wrap}>
        <span className={`text-xs ${variant === "onTheme" ? "text-white/70" : "text-ink3"}`}>Telegram подключён ✓</span>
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
    </div>
  );
}
