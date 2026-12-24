"use client";
import { useCallback, useEffect, useState } from "react";
import { api, type AuditEntry } from "@/lib/api";

const ACTIONS: { id: string; label: string }[] = [
  { id: "", label: "Todas las acciones" },
  { id: "user.suspend", label: "Suspensiones" },
  { id: "user.unsuspend", label: "Suspensiones levantadas" },
  { id: "user.role", label: "Cambios de rol" },
  { id: "user.verify", label: "Verificaciones" },
  { id: "post.pin", label: "Publicaciones fijadas" },
  { id: "post.spoiler", label: "Etiquetas de spoiler" },
  { id: "post.unpin", label: "Publicaciones desfijadas" },
  { id: "report.remove", label: "Contenido eliminado" },
  { id: "report.close", label: "Denuncias de contenido ya borrado" },
  { id: "report.dismiss", label: "Denuncias descartadas" },
  { id: "settings.update", label: "Cambios de ajustes" },
  { id: "content.remove", label: "Contenido eliminado por el personal" },
  { id: "content.restore", label: "Contenido restaurado" },
  { id: "community.edit", label: "Comunidades editadas" },
  { id: "community.archive", label: "Comunidades archivadas" },
  { id: "community.unarchive", label: "Comunidades reactivadas" },
  { id: "community.mod_add", label: "Moderadores nombrados" },
  { id: "community.mod_remove", label: "Moderadores retirados" },
  { id: "ads.approve", label: "Campañas aprobadas" },
  { id: "ads.reject", label: "Campañas rechazadas" },
  { id: "ads.credit", label: "Recargas de créditos" },
];
const PAGE = 50;
const fmt = new Intl.DateTimeFormat("es-DO", { dateStyle: "medium", timeStyle: "short" });
const when = (iso: string) => fmt.format(new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso : iso + "Z"));

export default function AdminAudit() {
  const [action, setAction] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<AuditEntry[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");

  const url = useCallback((offset: number) => {
    const p = new URLSearchParams({ limit: String(PAGE), offset: String(offset) });
    if (action) p.set("action", action);
    if (q.trim()) p.set("q", q.trim());
    return `/admin/audit?${p}`;
  }, [action, q]);

  useEffect(() => {
    setRows(null); setError("");
    const t = setTimeout(() => {
      api<AuditEntry[]>(url(0)).then(r => { setRows(r); setMore(r.length === PAGE); })
        .catch(e => { setError(e.message); setRows([]); });
    }, 250);
    return () => clearTimeout(t);
  }, [url]);

  async function loadMore() {
    const r = await api<AuditEntry[]>(url(rows?.length ?? 0));
    setRows(prev => [...(prev ?? []), ...r]); setMore(r.length === PAGE);
  }

  return (
    <div>
      <h1 className="mb-1 text-3xl font-bold tracking-tight">Auditoría</h1>
      <p className="mb-5 text-sm text-muted">Quién hizo qué y cuándo. El registro solo se amplía: nadie puede editarlo ni borrarlo desde el panel.</p>
      <div className="feed-bar">
        <select className="comment-sort-select" aria-label="Filtrar por acción" value={action} onChange={e => setAction(e.target.value)}>
          {ACTIONS.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
        <input type="search" className="user-search" placeholder="Buscar por admin, objetivo o motivo" aria-label="Buscar en la auditoría" value={q} onChange={e => setQ(e.target.value)} />
      </div>
      {error && <p role="alert" className="mb-3 text-sm font-bold text-red">{error}</p>}
      {rows === null && <div role="status" className="h-28 animate-pulse rounded-2xl border border-line bg-white"><span className="sr-only">Cargando registro</span></div>}
      {rows?.length === 0 && !error && <div className="feed-state" role="status"><p>Todavía no hay acciones registradas.</p></div>}
      <ol className="feed-list">
        {rows?.map(e => (
          <li key={e.id} className="panel audit-row">
            <div className="min-w-0 flex-1">
              <p><strong>@{e.actor ?? "desconocido"}</strong> · {e.action_label}</p>
              <p className="text-sm"><span className="audit-target">{e.target_label || `${e.target_type} #${e.target_id ?? ""}`}</span>{e.detail && <> — {e.detail}</>}</p>
            </div>
            <time className="text-xs text-muted" dateTime={e.created_at}>{when(e.created_at)}</time>
          </li>
        ))}
      </ol>
      {more && <button className="btn btn-white mx-auto mt-5 block" onClick={loadMore}>Ver más</button>}
    </div>
  );
}
