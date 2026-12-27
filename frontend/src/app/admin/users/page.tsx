"use client";
import Link from "next/link";
import { RoleBadge, VerifiedMark } from "@/components/Badges";
import { useCallback, useEffect, useState } from "react";
import { plural } from "@/lib/plural";
import { api, timeAgo, type AdminUser } from "@/lib/api";
import { useAuth } from "@/lib/auth";

type Filter = "all" | "suspended" | "admins";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Todos" }, { id: "suspended", label: "Suspendidos" }, { id: "admins", label: "Administradores" },
];
const PAGE = 30;

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [rows, setRows] = useState<AdminUser[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [suspending, setSuspending] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  const url = useCallback((offset: number) => {
    const p = new URLSearchParams({ status: filter, limit: String(PAGE), offset: String(offset) });
    if (q.trim()) p.set("q", q.trim());
    return `/admin/users?${p}`;
  }, [q, filter]);

  useEffect(() => {
    setRows(null); setError("");
    const t = setTimeout(() => {
      api<AdminUser[]>(url(0)).then(r => { setRows(r); setMore(r.length === PAGE); })
        .catch(e => { setError(e.message); setRows([]); });
    }, 250);
    return () => clearTimeout(t);
  }, [url]);

  async function loadMore() {
    const r = await api<AdminUser[]>(url(rows?.length ?? 0));
    setRows(prev => [...(prev ?? []), ...r]); setMore(r.length === PAGE);
  }

  async function act(u: AdminUser, path: string, json?: unknown, done = "") {
    setBusy(u.id); setError(""); setNotice("");
    try {
      const updated = await api<AdminUser>(`/admin/users/${u.id}/${path}`, { method: "POST", json });
      setRows(prev => {
        const next = (prev ?? []).map(x => (x.id === u.id ? updated : x));
        return filter === "suspended" ? next.filter(x => x.suspended_at) : filter === "admins" ? next.filter(x => x.is_admin) : next;
      });
      setNotice(done);
      setSuspending(null); setReason("");
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo completar la acción"); }
    setBusy(null);
  }

  return (
    <div>
      <h1 className="mb-1 text-3xl font-bold tracking-tight">Usuarios</h1>
      <p className="mb-5 text-sm text-muted">Busca cuentas, suspéndelas o cambia su rol. Un usuario suspendido no puede iniciar sesión y se le cierran las sesiones abiertas.</p>
      <div className="feed-bar">
        <div className="feed-tabs" role="group" aria-label="Filtrar usuarios">
          {FILTERS.map(f => <button key={f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>)}
        </div>
        <input type="search" className="user-search" placeholder="Buscar por usuario o correo" aria-label="Buscar usuarios" value={q} onChange={e => setQ(e.target.value)} />
      </div>
      {notice && <p role="status" className="mb-3 text-sm font-bold">{notice}</p>}
      {error && <p role="alert" className="mb-3 text-sm font-bold text-red">{error}</p>}
      {rows === null && <div role="status" className="h-28 animate-pulse rounded-2xl border border-line bg-white"><span className="sr-only">Cargando usuarios</span></div>}
      {rows?.length === 0 && !error && <div className="feed-state" role="status"><p>No hay usuarios con ese criterio.</p></div>}
      <ul className="feed-list">
        {rows?.map(u => {
          const self = u.id === me?.id;
          return (
            <li key={u.id} className="panel user-row">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/u/${u.username}`} className="font-bold hover:text-red">@{u.username}</Link>
                  <RoleBadge kind={u.is_admin ? "admin" : null} />
                  {u.is_verified && <VerifiedMark />}
                  {u.suspended_at && <span className="role-badge role-suspended">Suspendido</span>}
                  {self && <span className="text-xs text-muted">(tú)</span>}
                </div>
                <p className="text-sm text-muted">{u.email} · {u.level} · {plural(u.karma, "punto")} · {u.post_count} pub. · {u.comment_count} com. · se unió {timeAgo(u.created_at)}</p>
                <p className="text-sm" data-testid="report-history">
                  <strong>Denuncias contra este usuario:</strong> {plural(u.reports_against_confirmed, "confirmada", "confirmadas")} · {plural(u.reports_against_dismissed, "descartada", "descartadas")} · {plural(u.reports_against_open, "abierta", "abiertas")}
                  {u.reports_filed_resolved > 0 && <> · <strong>Las que hizo este usuario:</strong> {u.reports_filed_dismissed} de {u.reports_filed_resolved} {u.reports_filed_dismissed === 1 ? "descartada" : "descartadas"}</>}
                </p>
                {u.reports_against_confirmed === 0 && u.reports_against_dismissed + u.reports_against_open > 0 && !u.suspended_at && (
                  <p role="note" className="text-sm font-bold text-red">Ninguna denuncia contra este usuario se ha confirmado. Revisa su contenido antes de suspenderlo.</p>
                )}
                {u.suspended_at && <p className="text-sm"><strong>Motivo:</strong> {u.suspended_reason} · {timeAgo(u.suspended_at)}</p>}
                {suspending === u.id && (
                  <form className="mt-2 flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); void act(u, "suspend", { reason }, `@${u.username} fue suspendido.`); }}>
                    <input className="field" style={{ maxWidth: 360 }} required minLength={3} maxLength={200} autoFocus aria-label={`Motivo de la suspensión de ${u.username}`} placeholder="Motivo de la suspensión" value={reason} onChange={e => setReason(e.target.value)} />
                    <button className="btn btn-red" disabled={busy === u.id || reason.trim().length < 3}>Confirmar suspensión</button>
                    <button type="button" className="btn btn-white" onClick={() => { setSuspending(null); setReason(""); }}>Cancelar</button>
                  </form>
                )}
              </div>
              {suspending !== u.id && (
                <div className="mod-actions">
                  <button className="btn btn-white" disabled={busy === u.id} onClick={() => act(u, "verify", { verified: !u.is_verified }, u.is_verified ? `@${u.username} ya no está verificado.` : `@${u.username} quedó verificado.`)}>
                    {u.is_verified ? "Quitar verificación" : "Verificar"}
                  </button>
                  {!self && (
                    <>
                      {u.suspended_at
                        ? <button className="btn btn-white" disabled={busy === u.id} onClick={() => act(u, "unsuspend", undefined, `Se levantó la suspensión de @${u.username}.`)}>Levantar suspensión</button>
                        : !u.is_admin && <button className="btn btn-white" disabled={busy === u.id} onClick={() => { setSuspending(u.id); setReason(""); }}>Suspender</button>}
                      {!u.suspended_at && (
                        <button className="btn btn-white" disabled={busy === u.id} onClick={() => {
                          if (window.confirm(u.is_admin ? `¿Quitar el rol de administrador a @${u.username}?` : `¿Hacer administrador a @${u.username}? Tendrá acceso total al panel.`))
                            void act(u, "role", { is_admin: !u.is_admin }, u.is_admin ? `@${u.username} ya no es administrador.` : `@${u.username} ahora es administrador.`);
                        }}>{u.is_admin ? "Quitar admin" : "Hacer admin"}</button>
                      )}
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {more && <button className="btn btn-white mx-auto mt-5 block" onClick={loadMore}>Ver más</button>}
    </div>
  );
}
