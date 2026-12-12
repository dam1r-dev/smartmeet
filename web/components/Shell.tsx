"use client";
import { usePathname } from "next/navigation";

/** Узкая колонка для участников, во всю ширину — для экранов организатора. */
export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname() || "";
  const wide = path === "/organizer" || path.endsWith("/admin") || path.endsWith("/map");
  if (path === "/") {
    return <main className="mx-auto flex min-h-screen w-full max-w-[1120px] flex-col overflow-x-clip px-4 py-5 lg:px-8">{children}</main>;
  }
  return (
    <main className={wide ? "mx-auto flex min-h-screen w-full max-w-[1440px] flex-col px-4 py-6 lg:px-8" : "mx-auto flex min-h-screen w-full max-w-[480px] flex-col px-4 py-6"}>
      {children}
    </main>
  );
}
