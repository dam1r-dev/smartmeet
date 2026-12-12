"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { deleteAvatar, getMyProfile, putAvatar, updateMe, type JoinRequest, type MeResponse } from "@/lib/api";
import { useSession } from "@/lib/useSession";
import { ErrorBox, Logo, Spinner } from "@/components/ui";
import { ProfileForm } from "@/components/ProfileForm";
import { ThemeScope } from "@/components/ThemeScope";

export default function ProfileEditPage() {
  const { slug, token, handleError } = useSession();
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!token) return;
    getMyProfile(slug, token)
      .then(setMe)
      .catch((e) => setError(handleError(e)));
  }, [slug, token, handleError]);

  async function save(body: JoinRequest, avatar?: string | null) {
    if (!token) return;
    try {
      await updateMe(token, body);
      if (typeof avatar === "string") await putAvatar(token, avatar);
      else if (avatar === null) await deleteAvatar(token);
    } catch (e) {
      const msg = handleError(e); // 401 → очистит токен и уведёт на регистрацию
      throw e instanceof Error && msg ? e : new Error(msg || "Сессия устарела");
    }
    setSaved(true);
    setTimeout(() => router.push(`/e/${slug}/feed`), 900);
  }

  if (error) return <ErrorBox message={error} />;
  if (!me) return <Spinner />;

  return (
    <ThemeScope config={me.event.config} className="space-y-5 pb-8">
      <header className="flex items-center justify-between pt-2">
        <Logo size="text-2xl" />
        <Link href={`/e/${slug}/feed`} className="btn-ghost rounded-full px-4 py-2 text-sm">← Лента</Link>
      </header>
      <div>
        <h1 className="font-display text-2xl font-semibold">Редактировать анкету</h1>
        <p className="text-sm text-ink3">{me.event.name}. Ваши лайки и мэтчи сохранятся, рекомендации пересчитаются.</p>
      </div>
      {saved && (
        <p role="status" className="rounded-xl border border-cyan/40 bg-cyan/10 p-3 text-sm text-cyan">✓ Сохранено</p>
      )}
      <ProfileForm
        event={me.event}
        mode="edit"
        initial={{ participant: me.participant, contacts: me.contacts }}
        submitLabel="Сохранить"
        busyLabel="Сохраняем…"
        onSubmit={save}
      />
    </ThemeScope>
  );
}
