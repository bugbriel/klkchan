"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Feed from "@/components/Feed";
import { api, type Community } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function CommunityPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user, ready } = useAuth();
  const [c, setC] = useState<Community | null>(null);
  const [missing, setMissing] = useState(false);

  const load = useCallback(() => {
    api<Community>(`/communities/${slug}`).then(setC).catch(() => setMissing(true));
  }, [slug]);
  useEffect(() => { if (ready) load(); }, [ready, load, user]);

  async function toggle() {
    if (!user) { window.location.href = "/login"; return; }
    await api(`/communities/${slug}/join`, { method: c!.is_member ? "DELETE" : "POST" });
    load();
  }

  if (missing) return <p className="font-bold">Esa comunidad no existe. <Link href="/communities" className="text-red underline">Ver comunidades</Link></p>;
  if (!c) return <div className="h-32 animate-pulse rounded-2xl border-2 border-line bg-white" />;

  return (
    <div>
      <header className="sticker mb-5 rounded-2xl bg-white p-5">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl">c/{c.slug}</h1>
            <p className="font-bold">{c.name}</p>
            <p className="mt-1 text-muted">{c.description}</p>
            <p className="mt-2 text-sm font-bold">{c.member_count} miembros{c.allow_anonymous && " · 🎭 acepta anónimos"}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={toggle} className={`btn ${c.is_member ? "btn-white" : "btn-red"}`}>{c.is_member ? "Salir" : "Unirme"}</button>
            <Link href={`/submit?c=${c.slug}`} className="btn btn-sun">+ Publicar</Link>
          </div>
        </div>
      </header>
      <Feed path={`/communities/${slug}/posts`} defaultSort="hot" communityId={c.id} />
    </div>
  );
}
