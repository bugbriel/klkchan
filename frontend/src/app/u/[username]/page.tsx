"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import Feed from "@/components/Feed";
import ProfileCard from "@/components/ProfileCard";
import ProfileEditor from "@/components/ProfileEditor";
import { api, type User } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import Icon from "@/components/Icon";

export default function Profile() {
  const { username } = useParams<{ username: string }>();
  const { t } = useI18n();
  const [u, setU] = useState<User | null>(null);
  const [missing, setMissing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [version, setVersion] = useState(0);
  const { user: me, refresh } = useAuth();
  const router = useRouter();
  const wantsEdit = useSearchParams().get("editar") === "1";
  useEffect(() => { if (wantsEdit) setEditing(true); }, [wantsEdit]);
  const closeEditor = () => { setEditing(false); if (wantsEdit) router.replace(`/u/${username}`, { scroll: false }); };

  useEffect(() => { api<User>(`/users/${username}`).then(setU).catch(() => setMissing(true)); }, [username, version]);

  if (missing) return <p className="font-bold">{t("Ese usuario no existe.")}</p>;
  if (!u) return <div className="h-32 animate-pulse rounded-2xl border-2 border-line bg-white" />;

  return (
    <div>
      <div className="mb-5">
        <ProfileCard user={u} page>
          {me && me.username !== u.username && <Link href={`/chat?u=${u.username}`} className="btn btn-white mt-3"><Icon name="mail" width={18} height={18} /> {t("Enviar mensaje")}</Link>}
          {me?.username === u.username && !editing && <button type="button" className="btn btn-white mt-3" onClick={() => setEditing(true)}><Icon name="pencil" width={18} height={18} /> {t("Editar perfil")}</button>}
        </ProfileCard>
      </div>
      {editing && me?.username === u.username && <ProfileEditor user={u} onSaved={() => { setVersion(v => v + 1); refresh(); }} onClose={closeEditor} />}
      <section id="publicaciones" aria-label={t("Publicaciones")}><Feed path={`/users/${username}/posts`} defaultSort="new" empty={<p className="font-bold">{t("Aún no tiene publicaciones públicas.")}</p>} /></section>
    </div>
  );
}
