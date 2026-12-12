/* eslint-disable @next/next/no-img-element */
import { avatarSrc } from "@/lib/api";

/** Содержимое аватарки: картинка (если есть URL) или инициал. Кладите внутрь контейнера с кругом/скруглением и overflow:hidden. */
export function AvatarFace({ name, url }: { name: string; url?: string | null }) {
  if (url) return <img src={avatarSrc(url)} alt="" loading="lazy" draggable={false} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />;
  return <>{(name.trim()[0] || "?").toUpperCase()}</>;
}

/** Готовая круглая аватарка нужного размера (для списков и профиля). */
export function Avatar({ name, url, size = 48, ring, className = "" }: { name: string; url?: string | null; size?: number; ring?: string; className?: string }) {
  return (
    <div
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full font-display font-semibold text-white ${className}`}
      style={{
        width: size, height: size, fontSize: Math.round(size * 0.42),
        background: "linear-gradient(135deg, var(--a, var(--accent, #2f8cff)), color-mix(in oklab, var(--a, var(--accent, #2f8cff)) 50%, #8b5cff))",
        boxShadow: ring ? `0 0 0 3px ${ring}` : undefined,
      }}
      aria-hidden="true"
    >
      <AvatarFace name={name} url={url} />
    </div>
  );
}
