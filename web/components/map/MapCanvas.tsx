"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { avatarSrc, mapPlanSrc, type MapData, type MapNode } from "@/lib/api";
import { computeLayout, edgePath, ringColor, zoneColor } from "@/lib/map";
import "./map.css";

function NodeFace({ node, ring }: { node: MapNode; ring: string }) {
  const [bad, setBad] = useState(false);
  if (node.avatar_url && !bad) {
    return <img src={avatarSrc(node.avatar_url)} alt="" draggable={false} onError={() => setBad(true)} />;
  }
  return (
    <span
      aria-hidden="true"
      className="grid h-full w-full place-items-center"
      style={{ background: `linear-gradient(135deg, ${ring}, color-mix(in srgb, ${ring} 45%, #3b82ff))`, fontSize: "inherit" }}
    >
      {(node.name.trim()[0] || "?").toUpperCase()}
    </span>
  );
}

/**
 * Холст карты: план (или тёмная сетка), зоны-«пины», узлы-аватарки и светящиеся линии мэтчей.
 * Раскладка считается в пикселях и детерминированно (см. lib/map.ts), поэтому опрос не «прыгает».
 */
export function MapCanvas({ data, selfId, screen = false, showNames = false }: { data: MapData; selfId?: string | null; screen?: boolean; showNames?: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [planAspect, setPlanAspect] = useState<number | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const r = e.contentRect;
      setBox((b) => (Math.abs(b.w - r.width) < 1 && Math.abs(b.h - r.height) < 1 ? b : { w: r.width, h: r.height }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && setSelected(null);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const hasPlan = !!data.plan_url;
  const aspect = hasPlan && planAspect ? Math.max(0.8, Math.min(2.4, planAspect)) : box.w > 720 || screen ? 1.6 : 4 / 3;
  let W = box.w;
  let H = W / aspect;
  if (screen && box.h > 0 && H > box.h) {
    H = box.h;
    W = H * aspect;
  }
  W = Math.round(W);
  H = Math.round(H);
  const size = Math.max(26, Math.min(screen ? 76 : 56, W * 0.055));

  const layout = useMemo(() => (W > 0 ? computeLayout(data, W, H, size) : null), [data, W, H, size]);
  const pos = useMemo(() => new Map((layout?.placed ?? []).map((p) => [p.node.id, p])), [layout]);

  const visibleEdges = useMemo(() => data.edges.filter((e) => pos.has(e.a) && pos.has(e.b)), [data.edges, pos]);
  const active = selected ?? hover;
  const neighbors = useMemo(() => {
    const s = new Set<string>();
    if (active) for (const e of visibleEdges) { if (e.a === active) s.add(e.b); else if (e.b === active) s.add(e.a); }
    return s;
  }, [active, visibleEdges]);

  const sel = selected ? pos.get(selected) : null;
  const zoneIdx = new Map(data.zones.map((z, i) => [z.id, i]));

  return (
    <div ref={wrapRef} className={screen ? "flex h-full w-full items-center justify-center" : "w-full"} style={screen ? undefined : { aspectRatio: String(aspect) }}>
      {W > 0 && layout && (
        <div
          className="sm-canvas"
          style={{ width: W, height: H, fontSize: size * 0.42, flex: "none" }}
          role="group"
          aria-label="Карта мероприятия"
          onClick={() => setSelected(null)}
        >
          {data.plan_url && (
            <img
              src={mapPlanSrc(data.plan_url)}
              alt="План мероприятия"
              className="sm-plan"
              draggable={false}
              onLoad={(e) => {
                const im = e.currentTarget;
                if (im.naturalWidth && im.naturalHeight) setPlanAspect(im.naturalWidth / im.naturalHeight);
              }}
            />
          )}
          <div className="sm-vignette" />
          {data.watermark && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid select-none place-items-center px-[6%] text-center">
              <span className="font-black uppercase leading-[0.95] tracking-[0.06em] text-white" style={{ fontSize: Math.min(W * 0.11, H * 0.2) * Math.min(1, 14 / Math.max(14, data.watermark.length * 0.75)), opacity: 0.07 }}>
                {data.watermark}
              </span>
            </div>
          )}
          {!hasPlan && data.zones.length === 0 && (
            <div className="pointer-events-none absolute inset-x-0 bottom-[4%] text-center font-medium uppercase tracking-[0.2em] text-white/30" style={{ fontSize: Math.max(10, size * 0.22) }}>
              Все участники события · зоны появятся, когда организатор их добавит
            </div>
          )}

          {/* зоны: свечение под кластером */}
          {data.zones.map((z, i) => {
            const col = zoneColor(z, i);
            const R = (layout.radius[z.id] ?? size) + size * 0.9;
            return (
              <div
                key={`g-${z.id}`}
                className="sm-glow"
                style={{ left: `${z.x}%`, top: `${z.y}%`, width: R * 2, height: R * 2, background: `radial-gradient(circle, color-mix(in srgb, ${col} 34%, transparent), transparent 68%)`, animationDelay: `${(i % 5) * 0.6}s` }}
              />
            );
          })}
          {data.zones.map((z, i) => {
            const col = zoneColor(z, i);
            return (
              <div key={`p-${z.id}`} className="sm-pin" style={{ left: `${z.x}%`, top: `${z.y}%`, width: size * 0.9, height: size * 0.9, border: `2px dashed ${col}`, background: `color-mix(in srgb, ${col} 18%, #070d24)` }}>
                {z.emoji ? <span aria-hidden="true">{z.emoji}</span> : null}
              </div>
            );
          })}

          {/* линии мэтчей: поверх плана, под аватарками */}
          <svg className="sm-edges" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
            {visibleEdges.map((e) => {
              const a = pos.get(e.a)!;
              const b = pos.get(e.b)!;
              const d = edgePath(a.x, a.y, b.x, b.y, e.a + e.b);
              const on = active ? e.a === active || e.b === active : false;
              const dim = active ? !on : false;
              const col = on ? "#fff" : "var(--cyan)";
              return (
                <g key={e.a + e.b}>
                  <path className="sm-edge-base" d={d} stroke="var(--cyan)" strokeWidth={on ? 7 : 4} opacity={dim ? 0.03 : on ? 0.28 : 0.12} />
                  <path className="sm-edge-base" d={d} stroke="var(--cyan)" strokeWidth={on ? 2 : 1.2} opacity={dim ? 0.12 : on ? 0.95 : 0.5} />
                  <path className="sm-edge-flow" d={d} stroke={col} strokeWidth={on ? 2.4 : 1.6} opacity={dim ? 0.1 : 0.95} />
                </g>
              );
            })}
          </svg>

          {/* подписи зон */}
          {data.zones.map((z, i) => {
            const col = zoneColor(z, i);
            const cy = (z.y / 100) * H;
            const top = Math.max(26, cy - (layout.radius[z.id] ?? size) - 6);
            return (
              <div key={`l-${z.id}`} className="sm-zone-label" style={{ left: `${z.x}%`, top, borderColor: col, color: col }}>
                <span style={{ color: "#eaf2ff" }}>{z.emoji ? `${z.emoji} ` : ""}{z.name}</span>
                <span style={{ marginLeft: 6, color: col }}>{data.counts[z.id] ?? 0}</span>
              </div>
            );
          })}

          {/* узлы */}
          {layout.placed.map((p) => {
            const isSelf = p.node.id === selfId;
            const isActive = active === p.node.id;
            const dim = !!active && !isActive && !neighbors.has(p.node.id);
            const px = p.zone ? size : size * 0.86;
            const showName = showNames || isActive || neighbors.has(p.node.id) || isSelf;
            return (
              <div key={p.node.id}>
                <button
                  type="button"
                  className="sm-node"
                  aria-label={`${p.node.name}${p.node.role ? `, ${p.node.role}` : ""}`}
                  data-active={isActive || undefined}
                  data-dim={dim || undefined}
                  data-self={isSelf || undefined}
                  data-away={!p.zone || undefined}
                  style={{ left: p.x, top: p.y, width: px, height: px, ["--ring" as string]: p.zone ? p.color : ringColor(p.node.id), zIndex: isActive ? 5 : isSelf ? 4 : 3 }}
                  onClick={(e) => { e.stopPropagation(); setSelected((s) => (s === p.node.id ? null : p.node.id)); }}
                  onPointerEnter={(e) => e.pointerType === "mouse" && setHover(p.node.id)}
                  onPointerLeave={() => setHover(null)}
                >
                  <NodeFace node={p.node} ring={p.zone ? p.color : ringColor(p.node.id)} />
                </button>
                {showName && (
                  <span className="sm-name" style={{ left: p.x, top: p.y + px / 2 + 3, zIndex: 6 }}>
                    {isSelf ? "Вы" : p.node.name.split(" ")[0]}
                  </span>
                )}
              </div>
            );
          })}

          {/* карточка человека */}
          {sel && (() => {
            const below = sel.y < H * 0.55;
            const left = Math.max(110, Math.min(W - 110, sel.x));
            const zone = sel.zone ? data.zones[zoneIdx.get(sel.zone) ?? -1] : null;
            const links = visibleEdges.filter((e) => e.a === sel.node.id || e.b === sel.node.id).length;
            return (
              <div
                className="sm-pop"
                role="dialog"
                aria-label={sel.node.name}
                style={{ left, top: below ? sel.y + size / 2 + 8 : undefined, bottom: below ? undefined : H - sel.y + size / 2 + 8, transform: "translateX(-50%)" }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-2.5">
                  <div className="shrink-0 overflow-hidden rounded-full border-2 text-base" style={{ width: 40, height: 40, borderColor: sel.color, fontFamily: "var(--font-rubik)", fontWeight: 700, color: "#05070f" }}>
                    <NodeFace node={sel.node} ring={sel.color} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-ink">{sel.node.name}</div>
                    {sel.node.role && <div className="truncate text-xs text-ink3">{sel.node.role}</div>}
                  </div>
                </div>
                <div className="mt-2 text-[11px] text-ink3">
                  {zone ? `${zone.emoji ? zone.emoji + " " : ""}${zone.name}` : "В пути"}{links > 0 ? ` · мэтчей: ${links}` : ""}
                </div>
                <Link href={`/c/${encodeURIComponent(sel.node.card_code)}`} className="btn-accent mt-2.5 block rounded-xl py-2 text-center text-[13px]">
                  Открыть профиль
                </Link>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
