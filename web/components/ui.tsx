import type { Contacts, PublicProfile } from "@/lib/api";

/** Знак SmartMeet «Ток»: два человека и импульс между ними (design/logo). */
export function LogoMark({ className = "h-[1.15em] w-[1.15em]", spark = "#8ff4ff" }: { className?: string; spark?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" fill="currentColor">
      <defs>
        <linearGradient id="sm-logo-spark" x1="19" x2="45" y1="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="currentColor" stopOpacity=".6" />
          <stop offset=".5" stopColor={spark} />
          <stop offset="1" stopColor="currentColor" stopOpacity=".6" />
        </linearGradient>
      </defs>
      <circle cx="11" cy="27" r="6.6" />
      <circle cx="53" cy="27" r="6.6" />
      <path d="M0 52a11 15 0 0 1 22 0z" />
      <path d="M42 52a11 15 0 0 1 22 0z" />
      <path
        d="M19.5 27H26.2L27.5 24.6L29 31.5L30.6 19.5L32.3 34.5L34 21.3L35.5 29.8L36.9 25.6L37.9 27H44.5"
        fill="none" stroke="url(#sm-logo-spark)" strokeWidth="2.4" strokeLinecap="round" strokeMiterlimit="10"
      />
    </svg>
  );
}

export function Logo({ size = "text-3xl" }: { size?: string }) {
  return (
    <span className={`inline-flex items-center gap-[0.3em] font-display font-bold tracking-tight ${size}`}>
      <LogoMark />
      <span>
        Smart<span className="glow-text">Meet</span>
      </span>
    </span>
  );
}

export function Avatar({ name, size = 56 }: { name: string; size?: number }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full font-display font-semibold text-[#05070F]"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: "linear-gradient(135deg, #22E4FF, #3B82FF)",
        boxShadow: "0 0 18px rgba(34,228,255,0.45)",
      }}
    >
      {(name.trim()[0] || "?").toUpperCase()}
    </div>
  );
}

export function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-line bg-[#0D1B4A] px-2.5 py-1 text-xs text-ink2">
      {children}
    </span>
  );
}

export function Label({ children }: { children: React.ReactNode }) {
  return <div className="mb-1 text-[11px] font-semibold uppercase tracking-widest text-cyan/80">{children}</div>;
}

export function Spinner({ text = "Загрузка…" }: { text?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-ink3">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-cyan" />
      <span className="text-sm">{text}</span>
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="neon-card p-5 text-center">
      <p className="text-ink2">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="btn-ghost mt-4 rounded-xl px-4 py-2 text-sm">
          Повторить
        </button>
      )}
    </div>
  );
}

function normalize(kind: keyof Contacts, v: string): { href: string; text: string } {
  const s = v.trim();
  if (kind === "telegram") {
    const h = s.replace(/^@/, "").replace(/^https?:\/\/t\.me\//, "");
    return { href: `https://t.me/${h}`, text: `@${h}` };
  }
  if (kind === "github") {
    const h = s.replace(/^@/, "").replace(/^https?:\/\/(www\.)?github\.com\//, "");
    return { href: `https://github.com/${h}`, text: `github.com/${h}` };
  }
  if (kind === "linkedin") {
    const href = /^https?:\/\//.test(s) ? s : `https://${s}`;
    return { href, text: "LinkedIn" };
  }
  return { href: `mailto:${s}`, text: s };
}

const CONTACT_TITLES: Record<keyof Contacts, string> = {
  telegram: "Telegram",
  linkedin: "LinkedIn",
  github: "GitHub",
  email: "Email",
};

export function ContactLinks({ contacts }: { contacts: Contacts }) {
  const kinds = (Object.keys(CONTACT_TITLES) as (keyof Contacts)[]).filter((k) => contacts[k]);
  return (
    <ul className="space-y-2">
      {kinds.map((k) => {
        const { href, text } = normalize(k, contacts[k] as string);
        return (
          <li key={k} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-[#060C24] px-3 py-2 text-sm">
            <span className="text-ink3">{CONTACT_TITLES[k]}</span>
            <a href={href} target="_blank" rel="noopener noreferrer" className="truncate text-cyan hover:underline">
              {text}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export function PersonHeader({ p }: { p: PublicProfile }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar name={p.name} />
      <div className="min-w-0">
        <div className="truncate font-display text-lg font-semibold">{p.name}</div>
        {p.role && <div className="truncate text-sm text-ink2">{p.role}</div>}
      </div>
    </div>
  );
}
