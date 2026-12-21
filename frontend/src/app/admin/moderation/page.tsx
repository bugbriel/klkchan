"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, timeAgo, type ModReport, type ModStats } from "@/lib/api";
import { useAuth } from "@/lib/auth";

type Status = ModReport["status"];
const TABS: { id: Status; label: string; key: keyof Pick<ModStats, "open" | "removed" | "dismissed"> }[] = [
  { id: "open", label: "Abiertas", key: "open" },
  { id: "removed", label: "Eliminadas", key: "removed" },
  { id: "dismissed", label: "Descartadas", key: "dismissed" },
];

export default function ModerationPage() {
  const { user, ready } = useAuth();
  const [status, setStatus] = useState<Status>("open");
  const [community, setCommunity] = useState("");
  const [stats, setStats] = useState<ModStats | null>(null);
  const [rows, setRows] = useState<ModReport[] | null>(null);
  const [error, setError] = useState("");
  const [forbidden, setForbidden] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [s, q] = await Promise.all([
        api<ModStats>("/moderation/stats"),
        api<ModReport[]>(`/moderation/queue?status=${status}&limit=100${community ? `&community=${community}` : ""}`),
      ]);
      setStats(s); setRows(q);
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) setForbidden(true);
      else setError(e instanceof Error ? e.message : "No pudimos cargar la cola");
      setRows([]);
    }
  }, [status, community]);
  useEffect(() => { if (ready && user) { setRows(null); load(); } }, [ready, user, load]);

  async function resolve(r: ModReport, action: "remove" | "dismiss") {
    if (action === "remove" && !window.confirm("¿Eliminar este contenido? Los usuarios verán «[eliminado]».")) return;
    setBusy(r.id); setNotice("");
    try {
      await api(`/reports/${r.id}/resolve`, { method: "POST", json: { action } });
      setRows(prev => (prev ?? []).filter(x => x.id !== r.id));
      setNotice(action === "remove" ? "Contenido eliminado." : "Denuncia descartada.");
      api<ModStats>("/moderation/stats").then(setStats).catch(() => {});
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo resolver"); }
    setBusy(null);
  }

  if (ready && !user) return <p className="font-bold"><Link href="/login" className="text-red underline">Inicia sesión</Link> para entrar a moderación.</p>;
  if (forbidden) return <p className="font-bold" role="alert">Esta sección es solo para moderadores. Modera una comunidad para ver sus denuncias.</p>;

  // La lista viene de las estadísticas (todas las comunidades que moderas), no de las filas cargadas.
  const communityOptions = stats?.communities ?? [];
  const shown = rows ?? [];
  return (
    <div>
      <h1 className="mb-1 text-3xl font-bold tracking-tight">Moderación</h1>
      <p className="mb-5 text-sm text-muted">Cola de denuncias de las comunidades que moderas. El denunciante nunca se muestra.</p>
      <div className="feed-bar">
        <div className="feed-tabs" role="group" aria-label="Estado de las denuncias">
          {TABS.map(t => (
            <button key={t.id} aria-pressed={status === t.id} onClick={() => setStatus(t.id)}>
              {t.label}{stats ? ` (${stats[t.key]})` : ""}
            </button>
          ))}
        </div>
        {communityOptions.length > 1 && (
          <select className="comment-sort-select" aria-label="Filtrar por comunidad" value={community} onChange={e => setCommunity(e.target.value)}>
            <option value="">Todas las comunidades</option>
            {communityOptions.map(c => <option key={c} value={c}>c/{c}</option>)}
          </select>
        )}
      </div>
      {notice && <p role="status" className="mb-3 text-sm font-bold">{notice}</p>}
      {error && <div className="feed-state" role="alert"><p>{error}</p><button className="btn btn-white mt-3" onClick={load}>Reintentar</button></div>}
      {rows === null && <div role="status" className="h-28 animate-pulse rounded-2xl border border-line bg-white"><span className="sr-only">Cargando denuncias</span></div>}
      {rows !== null && !error && shown.length === 0 && <div className="feed-state" role="status"><p>{status === "open" ? "No hay denuncias abiertas. ¡Todo en orden!" : "Nada por aquí todavía."}</p></div>}
      <ul className="feed-list">
        {shown.map(r => (
          <li key={r.id} className="panel mod-item">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              <Link href={`/c/${r.community}`} className="community-chip">c/{r.community}</Link>
              <span>• {r.target_type === "post" ? "Publicación" : "Comentario"}</span>
              <span>• {timeAgo(r.created_at)}</span>
              {r.report_count > 1 && <span className="mod-count">{r.report_count} denuncias</span>}
              {r.unreliable_reporters > 0 && (
                <span className="mod-count" title="Suelen denunciar en falso: casi todas sus denuncias anteriores se descartaron. Revisa el contenido por tu cuenta.">
                  {r.unreliable_reporters === r.reporters ? "Denunciante poco fiable" : `${r.unreliable_reporters} de ${r.reporters} denunciantes poco fiables`}
                </span>
              )}
            </div>
            <p className="mod-excerpt">{r.excerpt || "Contenido no disponible"}</p>
            <p className="text-sm"><strong>{r.reasons.length > 1 ? "Motivos:" : "Motivo:"}</strong> {r.reasons.join(" · ") || r.reason}</p>
            <div className="mod-actions">
              {r.post_id && <Link href={`/post/${r.post_id}${r.target_type === "comment" ? `#comment-${r.target_id}` : ""}`} className="post-action">Ver en contexto</Link>}
              {r.status === "open" && (<>
                <button className="btn btn-red" disabled={busy === r.id} onClick={() => resolve(r, "remove")}>Eliminar contenido</button>
                <button className="btn btn-white" disabled={busy === r.id} onClick={() => resolve(r, "dismiss")}>Descartar</button>
              </>)}
              {r.status !== "open" && <span className="text-sm font-bold text-muted">{r.status === "removed" ? "Contenido eliminado" : "Descartada"}</span>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
