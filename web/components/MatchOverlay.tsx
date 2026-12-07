"use client";
import Link from "next/link";
import type { Match } from "@/lib/api";
import { ContactLinks } from "@/components/ui";
import "./feed-themes.css";

/** Оверлей взаимного мэтча (стекло, из варианта A) — для всех тем. */
export function MatchOverlay({ match, slug, myName, onClose }: { match: Match; slug: string; myName?: string; onClose: () => void }) {
  return (
    <div role="dialog" aria-modal="true" aria-label="Взаимный мэтч" className="sm-match">
      <div className="duo">
        <div className="ava me">{(myName?.trim()[0] || "Я").toUpperCase()}</div>
        <div className="ava her">{(match.participant.name.trim()[0] || "?").toUpperCase()}</div>
      </div>
      <h3>Взаимный мэтч!</h3>
      <p>Вы и {match.participant.name} хотите познакомиться. Контакты открыты.</p>
      <div className="contacts">
        <ContactLinks contacts={match.contacts} />
      </div>
      <div className="row" style={{ width: "100%", maxWidth: 380 }}>
        <Link href={`/e/${slug}/matches`} className="pri">Все мэтчи</Link>
        <button type="button" className="sec" onClick={onClose} autoFocus>Дальше</button>
      </div>
    </div>
  );
}
