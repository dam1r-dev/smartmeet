"use client";
// 2D-миниатюра лицевой стороны из той же canvas-текстуры (для сеток, без WebGL).
import { useEffect, useState } from "react";
import type { CardDesign } from "@/lib/api";
import { renderFaceUrl, type CardEvent } from "./cardTexture";

export function CardThumb({ design, event, className = "" }: { design: CardDesign; event: CardEvent; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const sig = JSON.stringify([design, event]);
  useEffect(() => {
    let dead = false;
    renderFaceUrl("front", design, event, undefined, 640).then((u) => !dead && setUrl(u)).catch(() => {});
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  return (
    <div className={`relative aspect-[1.586/1] w-full overflow-hidden rounded-[4%] shadow-[0_12px_30px_-10px_rgba(0,0,0,.7)] ring-1 ring-white/10 ${className}`} style={{ background: design.base }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt={event.name} draggable={false} className="h-full w-full object-cover" />}
    </div>
  );
}
