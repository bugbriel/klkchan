"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type AdminOverview } from "@/lib/api";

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
  useEffect(() => { api<AdminOverview>("/admin/overview").then(setO).catch(e => setError(e.message)); }, []);
  if (error) return <div className="feed-state" role="alert"><p>{error}</p></div>;
  if (!o) return <div className="h-40 animate-pulse rounded-2xl border border-line bg-white" role="status" aria-label="Cargando resumen" />;
  const max = Math.max(1, ...o.last_7_days.flatMap(d => [d.users, d.posts, d.comments]));
  return (
    <div>
      <h1 className="mb-1 text-3xl font-bold tracking-tight">Resumen</h1>
      <p className="mb-5 text-sm text-muted">Estado general de KLKChan.</p>
      <div className="stat-grid">
        <Stat label="Denuncias abiertas" value={o.open_reports} href="/admin/moderation" alert />
        <Stat label="Campañas pendientes" value={o.pending_campaigns} href="/admin/ads" alert />
        <Stat label="Usuarios" value={o.users} hint={`+${o.users_7d} en 7 días`} />
        <Stat label="Comunidades" value={o.communities} />
        <Stat label="Publicaciones" value={o.posts} hint={`+${o.posts_24h} en 24 h`} />
        <Stat label="Comentarios" value={o.comments} hint={`+${o.comments_24h} en 24 h`} />
      </div>
      <section className="panel mt-5" aria-label="Actividad de los últimos 7 días">
        <h2 className="mb-3 text-base font-bold">Actividad de los últimos 7 días</h2>
        <div className="chart-legend"><span><i className="dot dot-posts" />Publicaciones</span><span><i className="dot dot-comments" />Comentarios</span><span><i className="dot dot-users" />Usuarios nuevos</span></div>
        <div className="chart" role="img" aria-label={o.last_7_days.map(d => `${d.day}: ${d.posts} publicaciones, ${d.comments} comentarios, ${d.users} usuarios`).join(". ")}>
          {o.last_7_days.map(d => (
            <div key={d.day} className="chart-col">
              <div className="chart-bars">
                <span className="bar bar-posts" style={{ height: `${(d.posts / max) * 100}%` }} title={`${d.posts} publicaciones`} />
                <span className="bar bar-comments" style={{ height: `${(d.comments / max) * 100}%` }} title={`${d.comments} comentarios`} />
                <span className="bar bar-users" style={{ height: `${(d.users / max) * 100}%` }} title={`${d.users} usuarios`} />
              </div>
              <span className="chart-day">{d.day.slice(5)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
