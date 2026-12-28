"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import Feed from "@/components/Feed";
import ProfileCard from "@/components/ProfileCard";
import { api, type User } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import Icon from "@/components/Icon";

export default function Profile() {
  const { username } = useParams<{ username: string }>();
  const { t } = useI18n();
  const [u, setU] = useState<User | null>(null);
  const [missing, setMissing] = useState(false);
  const { user: me, ready } = useAuth();
  const router = useRouter();
  const wantsEdit = useSearchParams().get("editar") === "1";
  // Enlace antiguo (?editar=1). El perfil de otra persona se queda como está.
  const toSettings = wantsEdit && ready && (!me || me.username.toLowerCase() === username.toLowerCase());
  useEffect(() => { if (toSettings) router.replace("/settings/profile"); }, [toSettings, router]);

  useEffect(() => { api<User>(`/users/${username}`).then(setU).catch(() => setMissing(true)); }, [username]);

  if (missing) return <p className="font-bold">{t("Ese usuario no existe.")}</p>;
  if (!u || toSettings || (wantsEdit && !ready)) return <div className="h-32 animate-pulse rounded-2xl border-2 border-line bg-white" />;

  return (
    <div>
      <div className="mb-5">
        <ProfileCard user={u} page>
          {me && me.username !== u.username && <Link href={`/chat?u=${u.username}`} className="btn btn-white mt-3"><Icon name="mail" width={18} height={18} /> {t("Enviar mensaje")}</Link>}
          {me?.username === u.username && <Link href="/settings/profile" className="btn btn-white mt-3"><Icon name="pencil" width={18} height={18} /> {t("Editar perfil")}</Link>}
        </ProfileCard>
      </div>
      <section id="publicaciones" aria-label={t("Publicaciones")}><Feed path={`/users/${username}/posts`} defaultSort="new" empty={<p className="font-bold">{t("Aún no tiene publicaciones públicas.")}</p>} /></section>
    </div>
  );
}
