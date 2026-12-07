"use client";
// Ленивая обёртка: three.js не попадает в первые бандлы; пока грузится — плейсхолдер того же размера.
import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import type { Card3DProps } from "./Card3D";

const SIZE_CLASS = { sm: "max-w-[300px]", md: "max-w-[440px]", lg: "max-w-[600px]" } as const;

const Card3DImpl = dynamic<Card3DProps>(() => import("./Card3D"), { ssr: false, loading: () => null });

export function Card3D(props: Card3DProps) {
  const { size = "md", design, className = "", onReady } = props;
  const [ready, setReady] = useState(false);
  const handleReady = useCallback(() => {
    setReady(true);
    onReady?.();
  }, [onReady]);
  return (
    <div className={`relative mx-auto w-full ${SIZE_CLASS[size]} ${className}`}>
      <div className="grid aspect-[1.4/1] w-full place-items-center transition-opacity duration-500" style={{ opacity: ready ? 0 : 1 }} aria-hidden>
        <div
          className="aspect-[1.586/1] w-[90%] animate-pulse rounded-[4%] ring-1 ring-white/10"
          style={{ background: `linear-gradient(135deg, ${design.base}, #05070f)`, opacity: 0.7 }}
        />
      </div>
      <div className="absolute inset-0 transition-opacity duration-500" style={{ opacity: ready ? 1 : 0 }}>
        <Card3DImpl {...props} size="lg" className="" onReady={handleReady} />
      </div>
    </div>
  );
}
