"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Playfair_Display } from "next/font/google";
import { ApiError, getCard, type CardOut } from "@/lib/api";
import { ThemeScope } from "@/components/ThemeScope";
import "@/components/certificate.css";

const serif = Playfair_Display({ variable: "--font-cert", subsets: ["latin", "cyrillic"], weight: ["500", "700"], display: "swap" });

export default function CertificatePage() {
  const { code } = useParams<{ code: string }>();
  const [card, setCard] = useState<CardOut | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "notfound" | "error">("loading");
  const [errMsg, setErrMsg] = useState("");

  const load = useCallback(() => {
    setState("loading");
    getCard(code)
      .then((c) => {
        setCard(c);
        setState("ok");
      })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 404) setState("notfound");
        else {
          setErrMsg(e instanceof Error ? e.message : "Не удалось загрузить сертификат");
          setState("error");
        }
      });
  }, [code]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    if (card) document.title = `Сертификат · ${card.participant.name}`;
  }, [card]);

  const cfg = card?.event.config;
  const back = (
    <Link href={`/c/${encodeURIComponent(code)}`} className="back">← К карте</Link>
  );

  let msg: { title: string; text: string; action?: React.ReactNode } | null = null;
  if (state === "notfound") msg = { title: "Карта не найдена", text: "Проверьте ссылку или отсканируйте QR-код на карте ещё раз." };
  else if (state === "error") msg = { title: "Не удалось загрузить", text: errMsg || "Проверьте соединение.", action: <button type="button" onClick={load} style={{ border: 0, cursor: "pointer", borderRadius: 14, padding: "12px 20px", background: "var(--a)", color: "#fff", font: "600 14px system-ui" }}>Повторить</button> };
  else if (state === "ok" && card && cfg) {
    if (card.relation !== "self")
      msg = { title: "Сертификат доступен владельцу карты", text: "Откройте свою карту, приложив её к телефону или отсканировав QR-код, а затем зарегистрируйтесь на событии." };
    else if (!cfg.certificate.enabled)
      msg = { title: "Сертификаты не выдаются", text: "Организатор не включил сертификаты для этого события." };
    else if (cfg.phase !== "finished")
      msg = { title: "Сертификат появится после события", text: "Когда организатор завершит событие, здесь можно будет скачать именной сертификат." };
  }

  return (
    <ThemeScope config={cfg} className={`-mx-4 -my-6 ${serif.variable}`}>
      <div className="cert-page">
        {state === "loading" && (
          <div className="cert-msg" role="status" aria-busy="true">
            <p style={{ margin: 0 }}>Готовим сертификат…</p>
          </div>
        )}
        {msg && (
          <div className="cert-msg">
            <h1>{msg.title}</h1>
            <p>{msg.text}</p>
            {msg.action ?? <Link href={`/c/${encodeURIComponent(code)}`}>К карте</Link>}
          </div>
        )}
        {state === "ok" && card && cfg && !msg && (
          <>
            <div className="cert-bar">
              {back}
              <button type="button" className="dl" onClick={() => window.print()}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" /></svg>
                Скачать PDF
              </button>
            </div>
            <div className="cert-sheet">
              <article className="cert" aria-label={`Сертификат: ${card.participant.name}`}>
                <div className="cert-in">
                  <div className="glow" />
                  <div className="band" />
                  <div className="frame" />
                  <i className="corner tl" /><i className="corner tr" /><i className="corner bl" /><i className="corner br" />
                  <div className="cert-body">
                    <div className="cert-brand">
                      {cfg.logo ? <img className="lg" src={cfg.logo} alt="" /> : <div className="lg" aria-hidden="true">{(card.event.name.trim()[0] || "S").toUpperCase()}</div>}
                      <div className="tx">
                        <b>{card.event.name}</b>
                        {cfg.tagline && <span>{cfg.tagline}</span>}
                      </div>
                    </div>
                    <h1 className="cert-title">{cfg.certificate.title}</h1>
                    <div className="cert-lead">Настоящим подтверждается, что</div>
                    <div className="cert-name">{card.participant.name}</div>
                    <div className="cert-rule" />
                    {card.participant.role && <div className="cert-role">{card.participant.role}</div>}
                    <p className="cert-text">принял(а) участие в событии <b>«{card.event.name}»</b> и&nbsp;активно общался(лась) с&nbsp;другими участниками.</p>
                    <div className="cert-foot">
                      <div className="cert-sign">
                        <div className="line">{cfg.certificate.signer}</div>
                        <small>Подпись организатора</small>
                      </div>
                      <div className="cert-seal" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="9" r="5.5" /><path d="m8.5 13.5-1.5 7 5-2.5 5 2.5-1.5-7" /></svg>
                      </div>
                      <div className="cert-code">
                        <small>Код карты</small>
                        <b>{card.code}</b>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            </div>
            <p className="cert-hint">В окне печати выберите «Сохранить как PDF», формат A4, альбомная ориентация.</p>
          </>
        )}
      </div>
    </ThemeScope>
  );
}
