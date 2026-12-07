"use client";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ApiError, clearToken, getToken } from "./api";

/** Возвращает slug и токен; без токена отправляет на /e/[slug]. */
export function useSession() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const [token, setTok] = useState<string | null>(null);

  useEffect(() => {
    const t = getToken(slug);
    if (!t) router.replace(`/e/${slug}`);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else setTok(t);
  }, [slug, router]);

  const handleError = useCallback(
    (e: unknown): string => {
      if (e instanceof ApiError && e.status === 401) {
        clearToken(slug);
        router.replace(`/e/${slug}`);
        return "";
      }
      return e instanceof Error ? e.message : "Что-то пошло не так";
    },
    [slug, router],
  );

  return { slug, token, handleError };
}
