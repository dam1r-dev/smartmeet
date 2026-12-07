import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Rubik } from "next/font/google";
import { Suspense } from "react";
import { Shell } from "@/components/Shell";
import "./globals.css";

const rubik = Rubik({
  variable: "--font-rubik",
  subsets: ["latin", "cyrillic"],
  weight: ["500", "600", "700"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "cyrillic"],
});

const jbmono = JetBrains_Mono({
  variable: "--font-jbmono",
  subsets: ["latin", "cyrillic"],
  weight: ["500"],
});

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
    <html lang="ru" className={`${rubik.variable} ${inter.variable} ${jbmono.variable} antialiased`}>
      <body>
        <Suspense fallback={null}>
          <Shell>{children}</Shell>
        </Suspense>
      </body>
    </html>
  );
}
