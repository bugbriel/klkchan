"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, timeAgo, type AdminContent } from "@/lib/api";

type Kind = "post" | "comment";
type Status = "all" | "visible" | "deleted";
const PAGE = 30;
const key = (c: AdminContent) => `${c.kind}-${c.id}`;

export default function AdminContentPage() {
  const [kind, setKind] = useState<Kind>("post");
  const [status, setStatus] = useState<Status>("all");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<AdminContent[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ k: string; action: "remove" | "restore" } | null>(null);
  const [reason, setReason] = useState("");

  const url = useCallback((offset: number) => {
    const p = new URLSearchParams({ kind, status, limit: String(PAGE), offset: String(offset) });
    if (q.trim()) p.set("q", q.trim());
    return `/admin/content?${p}`;
  }, [kind, status, q]);

  useEffect(() => {
    setRows(null); setError("");
    const t = setTimeout(() => {
      api<AdminContent[]>(url(0)).then(r => { setRows(r); setMore(r.length === PAGE); })
        .catch(e => { setError(e.message); setRows([]); });
    }, 250);
    return () => clearTimeout(t);
  }, [url]);

  async function loadMore() {
    const r = await api<AdminContent[]>(url(rows?.length ?? 0));
    setRows(prev => [...(prev ?? []), ...r]); setMore(r.length === PAGE);
  }

  async function submit(c: AdminContent, action: "remove" | "restore") {
    setBusy(key(c)); setError(""); setNotice("");
    try {
      const updated = await api<AdminContent>(`/admin/content/${c.kind}/${c.id}/${action}`, { method: "POST", json: { reason } });
      setRows(prev => {
        const next = (prev ?? []).map(x => (key(x) === key(c) ? updated : x));
        return status === "all" ? next : next.filter(x => (status === "deleted" ? x.deleted : !x.deleted));
      });
      setNotice(action === "remove" ? "Contenido eliminado." : "Contenido restaurado."); setAsking(null); setReason("");
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo completar la acción"); }
    setBusy(null);
  }

  return (
    <div>
      <h1 className="mb-1 text-3xl font-bold tracking-tight">Contenido</h1>
      <p className="mb-5 text-sm text-muted">Busca publicaciones y comentarios, elimina lo que incumple las normas y restaura lo que se eliminó por error. Los autores anónimos no se revelan. Lo que borró su propio autor no se puede restaurar.</p>
      <div className="feed-bar">
        <div className="feed-tabs" role="group" aria-label="Tipo de contenido">
          <button aria-pressed={kind === "post"} onClick={() => setKind("post")}>Publicaciones</button>
          <button aria-pressed={kind === "comment"} onClick={() => setKind("comment")}>Comentarios</button>
        </div>
        <div className="feed-tabs" role="group" aria-label="Estado">
          <button aria-pressed={status === "all"} onClick={() => setStatus("all")}>Todo</button>
          <button aria-pressed={status === "visible"} onClick={() => setStatus("visible")}>Visible</button>
          <button aria-pressed={status === "deleted"} onClick={() => setStatus("deleted")}>Eliminado</button>
        </div>
        <input type="search" className="user-search" placeholder="Buscar texto" aria-label="Buscar contenido" value={q} onChange={e => setQ(e.target.value)} />
      </div>
      {notice && <p role="status" className="mb-3 text-sm font-bold">{notice}</p>}
      {error && <p role="alert" className="mb-3 text-sm font-bold text-red">{error}</p>}
      {rows === null && <div role="status" className="h-28 animate-pulse rounded-2xl border border-line bg-white"><span className="sr-only">Cargando contenido</span></div>}
      {rows?.length === 0 && !error && <div className="feed-state" role="status"><p>No hay contenido con ese criterio.</p></div>}
      <ul className="feed-list">
        {rows?.map(c => (
          <li key={key(c)} className="panel user-row">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                <Link href={`/c/${c.community}`} className="community-chip">c/{c.community}</Link>
                <span>• {c.is_anonymous ? "Anónimo" : `@${c.author}`}</span>
                <span>• {timeAgo(c.created_at)}</span>
                {c.reports > 0 && <span className="mod-count">{c.reports} {c.reports === 1 ? "denuncia" : "denuncias"}</span>}
                {c.deleted && <span className="role-badge role-suspended">Eliminado</span>}
              </div>
              <p className="mod-excerpt">{c.text}</p>
              <Link href={c.kind === "post" ? `/post/${c.post_id}` : `/post/${c.post_id}#comment-${c.id}`} className="text-sm font-bold text-red">Ver en contexto</Link>
              {asking?.k === key(c) && (
                <form className="mt-2 flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); void submit(c, asking.action); }}>
                  <input className="field" style={{ maxWidth: 320 }} autoFocus maxLength={200} aria-label="Motivo" placeholder={asking.action === "remove" ? "Motivo de la eliminación" : "Motivo de la restauración"} value={reason} onChange={e => setReason(e.target.value)} />
                  <button className="btn btn-red" disabled={busy === key(c)}>{asking.action === "remove" ? "Eliminar" : "Restaurar"}</button>
                  <button type="button" className="btn btn-white" onClick={() => { setAsking(null); setReason(""); }}>Cancelar</button>
                </form>
              )}
            </div>
            <div className="mod-actions">
              {!c.deleted && asking?.k !== key(c) && <button className="btn btn-white" onClick={() => { setAsking({ k: key(c), action: "remove" }); setReason(""); }}>Eliminar</button>}
              {c.deleted && c.restorable && asking?.k !== key(c) && <button className="btn btn-white" onClick={() => { setAsking({ k: key(c), action: "restore" }); setReason(""); }}>Restaurar</button>}
              {c.deleted && !c.restorable && <span className="text-xs text-muted">Borrado por su autor</span>}
            </div>
          </li>
        ))}
      </ul>
      {more && <button className="btn btn-white mx-auto mt-5 block" onClick={loadMore}>Ver más</button>}
    </div>
  );
}
