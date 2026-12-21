"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Feed from "@/components/Feed";
import { api, type Community } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { CommunityAvatar, communityColor } from "@/components/MyCommunities";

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
  if (!c) return <div className="h-32 animate-pulse rounded-2xl border border-line bg-white" />;

  return (
    <div>
      <header className="community-header">
        <div className="community-banner" style={{ background: `linear-gradient(120deg, ${communityColor(c.slug)}, var(--color-sun))` }} />
        <div className="community-head-row">
          <span className="community-logo"><CommunityAvatar slug={c.slug} size={64} /></span>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-extrabold">{c.name}</h1>
            <p className="text-sm text-muted">c/{c.slug} · {c.member_count} miembros{c.allow_anonymous && " · 🎭 acepta anónimos"}</p>
          </div>
          <div className="flex gap-2">
            {!c.archived && <Link href={`/submit?c=${c.slug}`} className="btn btn-white">+ Crear publicación</Link>}
            <button onClick={toggle} className={`btn join-btn ${c.is_member ? "btn-white joined" : "btn-red"}`} aria-pressed={c.is_member}>
              <span className="when-idle">{c.is_member ? "Unido" : "Unirme"}</span>
              {c.is_member && <span className="when-hover">Salir</span>}
            </button>
          </div>
        </div>
      </header>
      {c.archived && <p role="status" className="panel mb-3 text-sm font-bold">Esta comunidad está archivada: puedes leerla, pero ya no admite publicaciones ni comentarios.</p>}
      <Feed path={`/communities/${slug}/posts`} defaultSort="hot" communityId={c.id} />
    </div>
  );
}
