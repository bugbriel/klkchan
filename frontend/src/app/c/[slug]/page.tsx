"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import Feed from "@/components/Feed";
import { api, ApiError, type Community } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { setMembership, useCommunitiesVersion } from "@/lib/communities";
import { CommunityAvatar, communityColor } from "@/components/MyCommunities";
import Icon from "@/components/Icon";

export default function CommunityPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user, ready } = useAuth();
  const { t } = useI18n();
  const [c, setC] = useState<Community | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const version = useCommunitiesVersion();

  useEffect(() => { setMissing(false); setError(""); }, [slug]);
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    api<Community>(`/communities/${slug}`, { signal: controller.signal })
      .then((r) => { if (!controller.signal.aborted) { setC(r); setMissing(false); } })
      .catch((e) => {
        if (controller.signal.aborted) return;
        if (e instanceof ApiError && e.status === 404) setMissing(true);
        else setError("No pudimos cargar la comunidad. Recarga la página.");
      });
    return () => controller.abort();
  }, [slug, ready, user, version]);

  async function toggle() {
    if (!user) { window.location.href = "/login"; return; }
    if (busy) return;
    const join = !c!.is_member;
    setBusy(true); setError("");
    try {
      await setMembership(c!.slug, join);
      // Cambio inmediato; la recarga por el aviso confirma los datos del servidor.
      setC((prev) => prev && prev.is_member !== join ? { ...prev, is_member: join, member_count: Math.max(0, prev.member_count + (join ? 1 : -1)) } : prev);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : join ? "No pudimos unirte a la comunidad. Inténtalo de nuevo." : "No pudimos sacarte de la comunidad. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  if (missing) return <p className="font-bold">{t("Esa comunidad no existe.")} <Link href="/communities" className="text-red underline">{t("Ver comunidades")}</Link></p>;
  if (!c || c.slug !== slug.toLowerCase()) return error ? <p role="alert" className="font-bold text-red">{t(error)}</p> : <div className="h-32 animate-pulse rounded-2xl border border-line bg-white" />;

  return (
    <div>
      <header className="community-header">
        <div className="community-banner" style={{ background: `linear-gradient(120deg, ${communityColor(c.slug)}, var(--color-sun))` }} />
        <div className="community-head-row">
          <span className="community-logo"><CommunityAvatar slug={c.slug} size={64} /></span>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-extrabold">{c.name}</h1>
            <p className="text-sm text-muted">c/{c.slug} · {c.member_count} {t(c.member_count === 1 ? "miembro" : "miembros")}{c.allow_anonymous && ` · ${t("acepta anónimos")}`}</p>
          </div>
          <div className="flex gap-2">
            {!c.archived && <Link href={`/submit?c=${c.slug}`} className="btn btn-white">{t("+ Crear publicación")}</Link>}
            <button onClick={toggle} disabled={busy} aria-busy={busy} className={`btn join-btn ${c.is_member ? "btn-white joined" : "btn-red"}`} aria-pressed={c.is_member}>
              <span className="when-idle">{t(c.is_member ? "Unido" : "Unirme")}</span>
              {c.is_member && <span className="when-hover">{t("Salir")}</span>}
            </button>
          </div>
        </div>
      </header>
      {error && <p role="alert" className="panel mb-3 text-sm font-bold text-red">{t(error)}</p>}
      {c.archived && <p role="status" className="panel mb-3 text-sm font-bold">{t("Esta comunidad está archivada: puedes leerla, pero ya no admite publicaciones ni comentarios.")}</p>}
      <Feed path={`/communities/${slug}/posts`} defaultSort="hot" communityId={c.id} />
    </div>
  );
}
