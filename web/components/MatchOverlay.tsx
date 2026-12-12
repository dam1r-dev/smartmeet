"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getMe, getToken, type Match } from "@/lib/api";
import { AvatarFace } from "@/components/Avatar";
import { ContactLinks } from "@/components/ui";
import "./feed-themes.css";

/** Оверлей взаимного мэтча (стекло, из варианта A) — для всех тем. */
export function MatchOverlay({ match, slug, myName, myAvatar, onClose }: { match: Match; slug: string; myName?: string; myAvatar?: string | null; onClose: () => void }) {
  // свою аватарку берём из пропса, иначе подтягиваем из /me (оверлей используют страницы без этих данных)
  const [mine, setMine] = useState<string | null>(myAvatar ?? null);
  useEffect(() => {
    if (myAvatar !== undefined) return;
    const t = getToken(slug);
    if (t) getMe(t).then((m) => setMine(m?.participant.avatar_url ?? null)).catch(() => {});
  }, [slug, myAvatar]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Взаимный мэтч" className="sm-match">
      <div className="duo">
        <div className="ava me"><AvatarFace name={myName?.trim() || "Я"} url={mine} /></div>
        <div className="ava her"><AvatarFace name={match.participant.name} url={match.participant.avatar_url} /></div>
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
