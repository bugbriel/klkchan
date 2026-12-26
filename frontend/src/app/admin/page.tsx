"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { contar } from "@/lib/plural";
import { api, timeAgo, type AdminOverview, type AuditEntry } from "@/lib/api";

function Stat({ label, value, hint, href, alert = false }: { label: string; value: number; hint?: string; href?: string; alert?: boolean }) {
  const body = (<>
    <span className="stat-label">{label}</span>
    <strong className={`stat-value ${alert && value > 0 ? "stat-alert" : ""}`}>{value}</strong>
    {hint && <span className="stat-hint">{hint}</span>}
  </>);
  return href ? <Link href={href} className="stat-card">{body}</Link> : <div className="stat-card">{body}</div>;
}

export default function AdminHome() {
  const [o, setO] = useState<AdminOverview | null>(null);
  const [error, setError] = useState("");
  const [recent, setRecent] = useState<AuditEntry[]>([]);
  useEffect(() => {
    api<AdminOverview>("/admin/overview").then(setO).catch(e => setError(e.message));
    api<AuditEntry[]>("/admin/audit?limit=6").then(setRecent).catch(() => {});
  }, []);
  if (error) return <div className="feed-state" role="alert"><p>{error}</p></div>;
  if (!o) return <div className="h-40 animate-pulse rounded-2xl border border-line bg-white" role="status" aria-label="Cargando resumen" />;
  const max = Math.max(1, ...o.last_7_days.flatMap(d => [d.users, d.posts, d.comments]));
  return (
    <div>
      <h1 className="mb-1 text-3xl font-bold tracking-tight">Resumen</h1>
      <p className="mb-5 text-sm text-muted">Estado general de KLKChan.</p>
      <div className="stat-grid">
        <Stat label={o.open_reports === 1 ? "Denuncia abierta" : "Denuncias abiertas"} value={o.open_reports} href="/admin/moderation" alert />
        <Stat label={o.pending_campaigns === 1 ? "Campaña pendiente" : "Campañas pendientes"} value={o.pending_campaigns} href="/admin/ads" alert />
        <Stat label={o.users === 1 ? "Usuario" : "Usuarios"} value={o.users} hint={`+${o.users_7d} en 7 días`} />
        <Stat label={o.communities === 1 ? "Comunidad" : "Comunidades"} value={o.communities} />
        <Stat label={o.posts === 1 ? "Publicación" : "Publicaciones"} value={o.posts} hint={`+${o.posts_24h} en 24 h`} />
        <Stat label={o.comments === 1 ? "Comentario" : "Comentarios"} value={o.comments} hint={`+${o.comments_24h} en 24 h`} />
      </div>
      <section className="panel mt-5" aria-label="Actividad de los últimos 7 días">
        <h2 className="mb-3 text-base font-bold">Actividad de los últimos 7 días</h2>
        <div className="chart-legend"><span><i className="dot dot-posts" />Publicaciones</span><span><i className="dot dot-comments" />Comentarios</span><span><i className="dot dot-users" />Usuarios nuevos</span></div>
        <div className="chart" role="img" aria-label={o.last_7_days.map(d => `${d.day}: ${contar(d.posts, "publicación", "publicaciones")}, ${contar(d.comments, "comentario", "comentarios")}, ${contar(d.users, "usuario", "usuarios")}`).join(". ")}>
          {o.last_7_days.map(d => (
            <div key={d.day} className="chart-col">
              <div className="chart-bars">
                <span className="bar bar-posts" style={{ height: `${(d.posts / max) * 100}%` }} title={contar(d.posts, "publicación", "publicaciones")} />
                <span className="bar bar-comments" style={{ height: `${(d.comments / max) * 100}%` }} title={contar(d.comments, "comentario", "comentarios")} />
                <span className="bar bar-users" style={{ height: `${(d.users / max) * 100}%` }} title={contar(d.users, "usuario", "usuarios")} />
              </div>
              <span className="chart-day">{d.day.slice(5)}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="panel mt-5" aria-label="Actividad reciente del equipo">
        <div className="mb-2 flex items-center justify-between"><h2 className="text-base font-bold">Actividad reciente del equipo</h2><Link href="/admin/audit" className="text-sm font-bold text-red">Ver todo</Link></div>
        {recent.length === 0 && <p className="text-sm text-muted">Todavía no hay acciones registradas.</p>}
        <ul className="grid gap-2">
          {recent.map(e => (
            <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span><strong>@{e.actor ?? "desconocido"}</strong> · {e.action_label} <span className="text-muted">{e.target_label}</span></span>
              <span className="text-xs text-muted">{timeAgo(e.created_at)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
