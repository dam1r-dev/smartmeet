import type { Metadata, Viewport } from "next";
import { Inter, Rubik } from "next/font/google";
import { Suspense } from "react";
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
    <html lang="ru" className={`${rubik.variable} ${inter.variable} antialiased`}>
      <body>
        <main className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col px-4 py-6">
          <Suspense fallback={null}>{children}</Suspense>
        </main>
      </body>
    </html>
  );
}
