import type { MaterialKind } from "@/lib/api";

export const MATERIAL_KINDS: { kind: MaterialKind; label: string; hint: string }[] = [
  { kind: "photo", label: "Фото", hint: "Альбом или фотография" },
  { kind: "video", label: "Видео", hint: "Запись выступления" },
  { kind: "slides", label: "Презентация", hint: "Слайды спикера" },
  { kind: "link", label: "Ссылка", hint: "Любой полезный ресурс" },
];

export const MATERIAL_LABEL: Record<MaterialKind, string> = {
  photo: "Фото",
  video: "Видео",
  slides: "Презентация",
  link: "Ссылка",
};

const p = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export function MaterialIcon({ kind, size = 22 }: { kind: MaterialKind; size?: number }) {
  const props = { ...p, width: size, height: size };
  switch (kind) {
    case "photo":
      return <svg {...props}><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="1.8" /><path d="m4 18 5.2-5 3.8 3.5 2.5-2.3L20 18" /></svg>;
    case "video":
      return <svg {...props}><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m10.5 9.3 4.2 2.7-4.2 2.7Z" fill="currentColor" /></svg>;
    case "slides":
      return <svg {...props}><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M12 16v4M8 20h8M7 12l3-3 2.5 2L17 8" /></svg>;
    default:
      return <svg {...props}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 10 18.7l1-1" /></svg>;
  }
}

/** Только http(s)-ссылки попадают в href. */
export function safeUrl(u: string): string | undefined {
  return /^https?:\/\//i.test(u) ? u : undefined;
}
