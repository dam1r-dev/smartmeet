"use client";
import type { EventConfig } from "@/lib/api";

/** Применяет акцентный цвет события к вложенным элементам (--accent и --cyan). */
export function ThemeScope({ config, children, className }: { config?: EventConfig | null; children: React.ReactNode; className?: string }) {
  const accent = config?.accent;
  const style = accent ? ({ "--accent": accent, "--cyan": accent } as React.CSSProperties) : undefined;
  return (
    <div className={className} style={style}>
      {children}
    </div>
  );
}
