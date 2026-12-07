"use client";

import { useLayoutEffect, useRef, useState } from "react";

const W = 375;
const H = 760;

/** Макет телефона 375×760 для живого превью. На узких экранах пропорционально уменьшается. */
export function PhoneFrame({ children, loading }: { children: React.ReactNode; loading?: boolean }) {
  const outer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / W));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={outer} className="mx-auto w-full" style={{ maxWidth: W, height: H * scale }}>
      <div
        className="relative shrink-0 overflow-hidden rounded-[46px] border-[10px] border-[#1a1d24] bg-black shadow-[0_30px_80px_rgba(0,0,0,0.6),0_0_0_1px_rgba(255,255,255,0.06)]"
        style={{ width: W, height: H, transform: `scale(${scale})`, transformOrigin: "top left" }}
      >
        <div className="pointer-events-none absolute left-1/2 top-2.5 z-30 h-[30px] w-[110px] -translate-x-1/2 rounded-[20px] bg-black" />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex h-11 items-center justify-between px-[26px] pt-3 text-[13px] font-semibold text-white/90">
          <span>9:41</span>
          <span>●●● 5G</span>
        </div>
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[2px] overflow-hidden"
          aria-hidden="true"
          style={{ opacity: loading ? 1 : 0, transition: "opacity .25s" }}
        >
          <div className="phone-loading h-full w-1/3 bg-white/80" />
        </div>
        <div className="no-scrollbar h-full overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>
  );
}
