"use client";
import type { EventConfig } from "@/lib/api";
import { hubTheme } from "@/lib/hub";

/**
 * Применяет акцентный цвет события к вложенным элементам (--accent и --cyan).
 * С `hub` дополнительно применяет hub_style (фон, текст, карточки, радиусы, шрифт) — только для публичной страницы события.
 */
export function ThemeScope({ config, children, className, hub }: { config?: EventConfig | null; children: React.ReactNode; className?: string; hub?: boolean }) {
  const accent = config?.accent;
  const theme = hub && accent ? hubTheme(config?.hub_style, accent) : null;
  const style = accent ? ({ "--accent": accent, "--cyan": accent, ...(theme?.style ?? {}) } as React.CSSProperties) : undefined;
  return (
    <>
      <div className={theme?.bgLayer ? `relative z-[1] ${className ?? ""}` : className} style={style} {...(theme?.data ?? {})}>
        {children}
      </div>
      {/* фон под содержимым: z-0 + контент relative z-[1]; -z-10 уходил под фон body */}
      {theme?.bgLayer && <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0" style={{ background: theme.bgLayer }} />}
    </>
  );
}
