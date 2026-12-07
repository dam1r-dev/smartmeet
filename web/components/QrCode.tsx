"use client";
import { useMemo } from "react";
import QRCode from "qrcode";

/** Настоящий QR как SVG (один <path>), без внешних сервисов. */
export function QrCode({ value, label, className, dark = "#05070d", light = "#ffffff" }: { value: string; label?: string; className?: string; dark?: string; light?: string }) {
  const { size, d } = useMemo(() => {
    try {
      const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
      const n = qr.modules.size;
      const data = qr.modules.data;
      let path = "";
      for (let y = 0; y < n; y++) {
        let x = 0;
        while (x < n) {
          if (data[y * n + x]) {
            let w = 1;
            while (x + w < n && data[y * n + x + w]) w++;
            path += `M${x} ${y}h${w}v1h-${w}z`;
            x += w;
          } else x++;
        }
      }
      return { size: n, d: path };
    } catch {
      return { size: 0, d: "" };
    }
  }, [value]);
  if (!size) return null;
  const q = 2; // тихая зона
  return (
    <svg
      className={className}
      viewBox={`${-q} ${-q} ${size + q * 2} ${size + q * 2}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label ?? "QR-код"}
    >
      <rect x={-q} y={-q} width={size + q * 2} height={size + q * 2} fill={light} />
      <path d={d} fill={dark} />
    </svg>
  );
}
