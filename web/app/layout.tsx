import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Shell } from "@/components/Shell";
import { FONT_VARS } from "@/lib/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "SmartMeet — нетворкинг на мероприятиях",
  description:
    "AI находит на мероприятии людей, с которыми вам будет полезно познакомиться",
};

export const viewport: Viewport = {
  themeColor: "#05070F",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={`${FONT_VARS} antialiased`}>
      <body>
        <Suspense fallback={null}>
          <Shell>{children}</Shell>
        </Suspense>
      </body>
    </html>
  );
}
