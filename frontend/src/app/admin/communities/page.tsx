"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { contar } from "@/lib/plural";
import { api, type AdminCommunity } from "@/lib/api";
import { notifyCommunitiesChanged } from "@/lib/communities";

type Filter = "all" | "active" | "archived";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Todas" }, { id: "active", label: "Activas" }, { id: "archived", label: "Archivadas" },
];
const PAGE = 30;

export default function AdminCommunities() {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [rows, setRows] = useState<AdminCommunity[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [username, setUsername] = useState("");

  const url = useCallback((offset: number) => {
    const p = new URLSearchParams({ status: filter, limit: String(PAGE), offset: String(offset) });
    if (q.trim()) p.set("q", q.trim());
    return `/admin/communities?${p}`;
  }, [q, filter]);

  useEffect(() => {
    setRows(null); setError("");
    const t = setTimeout(() => {
      api<AdminCommunity[]>(url(0)).then(r => { setRows(r); setMore(r.length === PAGE); })
        .catch(e => { setError(e.message); setRows([]); });
    }, 250);
    return () => clearTimeout(t);
  }, [url]);

  async function loadMore() {
    const r = await api<AdminCommunity[]>(url(rows?.length ?? 0));
    setRows(prev => [...(prev ?? []), ...r]); setMore(r.length === PAGE);
  }

  async function act(c: AdminCommunity, request: () => Promise<AdminCommunity>, done: string) {
    setBusy(c.slug); setError(""); setNotice("");
    try {
      const updated = await request();
      setRows(prev => {
        const next = (prev ?? []).map(x => (x.slug === c.slug ? updated : x));
        return filter === "archived" ? next.filter(x => x.archived_at) : filter === "active" ? next.filter(x => !x.archived_at) : next;
      });
      setNotice(done); setAdding(null); setUsername("");
      notifyCommunitiesChanged();
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo completar la acción"); }
    setBusy(null);
  }

  return (
    <div>
      <h1 className="mb-1 text-3xl font-bold tracking-tight">Comunidades</h1>
      <p className="mb-5 text-sm text-muted">Nombra o retira moderadores y archiva comunidades. Una comunidad archivada se oculta de los listados y deja de admitir publicaciones y comentarios, pero sigue siendo legible.</p>
      <div className="feed-bar">
        <div className="feed-tabs" role="group" aria-label="Filtrar comunidades">
          {FILTERS.map(f => <button key={f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>)}
        </div>
        <input type="search" className="user-search" placeholder="Buscar comunidad" aria-label="Buscar comunidades" value={q} onChange={e => setQ(e.target.value)} />
      </div>
      {notice && <p role="status" className="mb-3 text-sm font-bold">{notice}</p>}
      {error && <p role="alert" className="mb-3 text-sm font-bold text-red">{error}</p>}
      {rows === null && <div role="status" className="h-28 animate-pulse rounded-2xl border border-line bg-white"><span className="sr-only">Cargando comunidades</span></div>}
      {rows?.length === 0 && !error && <div className="feed-state" role="status"><p>No hay comunidades con ese criterio.</p></div>}
      <ul className="feed-list">
        {rows?.map(c => (
          <li key={c.id} className="panel user-row">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/c/${c.slug}`} className="font-bold hover:text-red">c/{c.slug}</Link>
                <span className="text-sm text-muted">{c.name}</span>
                {c.archived_at && <span className="role-badge role-suspended">Archivada</span>}
              </div>
              <p className="text-sm text-muted"><span className="capitalize">{c.kind}</span> · {contar(c.member_count, "miembro", "miembros")} · {contar(c.post_count, "publicación", "publicaciones")}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-bold">Moderadores:</span>
                {c.moderators.length === 0 && <span className="text-sm text-muted">ninguno</span>}
                {c.moderators.map(m => (
                  <span key={m} className="flair">
                    @{m}
                    {m !== c.founder && <button className="ml-1 font-bold" aria-label={`Quitar a @${m} como moderador de c/${c.slug}`} disabled={busy === c.slug}
                      onClick={() => act(c, () => api<AdminCommunity>(`/admin/communities/${c.slug}/moderators/${m}`, { method: "DELETE" }), `@${m} ya no modera c/${c.slug}.`)}>×</button>}
                  </span>
                ))}
              </div>
              {adding === c.slug && (
                <form className="mt-2 flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); void act(c, () => api<AdminCommunity>(`/admin/communities/${c.slug}/moderators`, { method: "POST", json: { username } }), `@${username.replace(/^@/, "")} ahora modera c/${c.slug}.`); }}>
                  <input className="field" style={{ maxWidth: 260 }} required autoFocus maxLength={25} aria-label={`Usuario a nombrar moderador de c/${c.slug}`} placeholder="Nombre de usuario" value={username} onChange={e => setUsername(e.target.value)} />
                  <button className="btn btn-red" disabled={busy === c.slug || !username.trim()}>Nombrar</button>
                  <button type="button" className="btn btn-white" onClick={() => { setAdding(null); setUsername(""); }}>Cancelar</button>
                </form>
              )}
            </div>
            <div className="mod-actions">
              {adding !== c.slug && <button className="btn btn-white" disabled={busy === c.slug} onClick={() => { setAdding(c.slug); setUsername(""); }}>Añadir moderador</button>}
              {c.archived_at
                ? <button className="btn btn-white" disabled={busy === c.slug} onClick={() => act(c, () => api<AdminCommunity>(`/admin/communities/${c.slug}/unarchive`, { method: "POST" }), `c/${c.slug} fue reactivada.`)}>Reactivar</button>
                : <button className="btn btn-white" disabled={busy === c.slug} onClick={() => { if (window.confirm(`¿Archivar c/${c.slug}? Dejará de admitir publicaciones y comentarios.`)) void act(c, () => api<AdminCommunity>(`/admin/communities/${c.slug}/archive`, { method: "POST" }), `c/${c.slug} fue archivada.`); }}>Archivar</button>}
            </div>
          </li>
        ))}
      </ul>
      {more && <button className="btn btn-white mx-auto mt-5 block" onClick={loadMore}>Ver más</button>}
    </div>
  );
}
