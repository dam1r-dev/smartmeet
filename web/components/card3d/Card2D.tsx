"use client";
// Запасной вариант без WebGL: плоская карта с CSS-переворотом, та же canvas-текстура.
import { useEffect, useState } from "react";
import { renderFaceUrl } from "./cardTexture";
import type { Card3DProps } from "./Card3D";

const SIZE_CLASS = { sm: "max-w-[300px]", md: "max-w-[440px]", lg: "max-w-[600px]" } as const;

export function Card2D({ design, event, person, size = "md", initialSide = "front", side, onSideChange, onReady, interactive = true, className = "" }: Card3DProps) {
  const [urls, setUrls] = useState<{ front: string; back: string } | null>(null);
  const [flipped, setFlipped] = useState(initialSide === "back");
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const sig = JSON.stringify([design, event, person]);

  useEffect(() => {
    let dead = false;
    const t = setTimeout(async () => {
      const [front, back] = await Promise.all([renderFaceUrl("front", design, event, person, 1024), renderFaceUrl("back", design, event, person, 1024)]);
      if (!dead) {
        setUrls({ front, back });
        onReady?.();
      }
    }, 80);
    return () => {
      dead = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const isBack = side ? side === "back" : flipped;
  const toggle = () => {
    if (!interactive) return;
    setFlipped(!isBack);
    onSideChange?.(isBack ? "front" : "back");
  };
  const face: React.CSSProperties = { position: "absolute", inset: 0, backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", borderRadius: "3.8%", overflow: "hidden", boxShadow: "0 18px 40px -12px rgba(0,0,0,.6), inset 0 0 0 1px rgba(255,255,255,.12)" };

  return (
    <div className={`mx-auto w-full ${SIZE_CLASS[size]} ${className}`}>
      <div
        className="aspect-[1.4/1] w-full select-none"
        style={{ perspective: 1100, display: "grid", placeItems: "center" }}
        onPointerMove={(e) => {
          if (!interactive || e.pointerType !== "mouse") return;
          const r = e.currentTarget.getBoundingClientRect();
          setTilt({ x: ((e.clientX - r.left) / r.width - 0.5) * 18, y: -((e.clientY - r.top) / r.height - 0.5) * 12 });
        }}
        onPointerLeave={() => setTilt({ x: 0, y: 0 })}
      >
        <div
          role={interactive ? "button" : "img"}
          tabIndex={interactive ? 0 : -1}
          aria-label="Карточка события"
          onClick={toggle}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), toggle())}
          style={{
            position: "relative",
            width: "90%",
            aspectRatio: "1.586 / 1",
            transformStyle: "preserve-3d",
            transform: `rotateX(${tilt.y}deg) rotateY(${(isBack ? 180 : 0) + tilt.x}deg)`,
            transition: "transform .7s cubic-bezier(.2,.9,.25,1.1)",
            cursor: interactive ? "pointer" : "default",
            background: urls ? "transparent" : design.base,
            borderRadius: "3.8%",
            outline: "none",
          }}
        >
          {/* eslint-disable @next/next/no-img-element */}
          <div style={face}>{urls && <img src={urls.front} alt="" draggable={false} style={{ width: "100%", height: "100%", display: "block" }} />}</div>
          <div style={{ ...face, transform: "rotateY(180deg)" }}>{urls && <img src={urls.back} alt="" draggable={false} style={{ width: "100%", height: "100%", display: "block" }} />}</div>
          {/* eslint-enable @next/next/no-img-element */}
        </div>
      </div>
    </div>
  );
}
