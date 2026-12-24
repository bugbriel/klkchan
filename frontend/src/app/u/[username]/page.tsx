"use client";
import { plural } from "@/lib/plural";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import Feed from "@/components/Feed";
import ProfileEditor from "@/components/ProfileEditor";
import { api, mediaUrl, type User } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import Icon from "@/components/Icon";

export default function Profile() {
  const { username } = useParams<{ username: string }>();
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

  if (missing) return <p className="font-bold">Ese usuario no existe.</p>;
  if (!u) return <div className="h-32 animate-pulse rounded-2xl border-2 border-line bg-white" />;

  return (
    <div>
      <header className="sticker mb-5 rounded-2xl bg-white p-5">
        <div className="flex flex-wrap items-center gap-3">
          {u.avatar_url
            ? <img src={mediaUrl(u.avatar_url) ?? ""} alt="" className="h-14 w-14 rounded-full object-cover" />
            : <span className="flex h-14 w-14 items-center justify-center rounded-full avatar-fill font-display text-2xl">{u.username[0].toUpperCase()}</span>}
          <div>
            <h1 className="font-display text-2xl">@{u.username}</h1>
            <p className="text-sm font-bold text-muted">{u.display_name}</p>
          </div>
          <span className="sticker-sm ml-auto rounded-full bg-sun px-3 py-1 font-black">{u.level}</span>
        </div>
        {me?.username === u.username && !editing && <button type="button" className="btn btn-white mt-3" onClick={() => setEditing(true)}><Icon name="pencil" width={18} height={18} /> Editar perfil</button>}
        {u.bio && <p className="mt-3">{u.bio}</p>}
        <p className="mt-3 text-sm font-bold">{u.karma} karma · {plural(u.post_count, "publicación", "publicaciones")} · {plural(u.comment_count, "comentario")}</p>
        {u.badges.length > 0 && (
          <p id="insignias" className="mt-2 flex flex-wrap gap-2">
            {u.badges.map((b) => <span key={b} className="profile-badge"><Icon name="trophy" width={14} height={14} />{b}</span>)}
          </p>
        )}
      </header>
      {editing && me?.username === u.username && <ProfileEditor user={u} onSaved={() => { setVersion(v => v + 1); refresh(); }} onClose={closeEditor} />}
      <section id="publicaciones" aria-label="Publicaciones"><Feed path={`/users/${username}/posts`} defaultSort="new" empty={<p className="font-bold">Aún no tiene publicaciones públicas.</p>} /></section>
    </div>
  );
}
