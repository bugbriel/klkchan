"use client";
import { useEffect, useState } from "react";
import { api, type SiteSettings } from "@/lib/api";

const ROLES: [string, boolean, boolean, boolean][] = [
  ["Ver y resolver denuncias", true, true, true],
  ["Eliminar contenido", true, true, true],
  ["Editar reglas y descripción", false, true, true],
  ["Nombrar o quitar moderadores", false, true, true],
  ["Archivar comunidades", false, false, true],
  ["Suspender usuarios", false, false, true],
  ["Cambiar ajustes del sitio", false, false, true],
];
type NumberKey = "report_daily_limit" | "report_flag_min" | "report_flag_percent" | "report_block_min" | "report_block_percent";

export default function AdminSettings() {
  const [saved, setSaved] = useState<SiteSettings | null>(null);
  const [form, setForm] = useState<SiteSettings | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { api<SiteSettings>("/admin/settings").then(s => { setSaved(s); setForm(s); }).catch(e => setError(e.message)); }, []);
  if (!form || !saved) return error
    ? <div className="feed-state" role="alert"><p>{error}</p></div>
    : <div className="h-40 animate-pulse rounded-2xl border border-line bg-white" role="status" aria-label="Cargando ajustes" />;

  const set = <K extends keyof SiteSettings>(k: K, v: SiteSettings[K]) => { setForm({ ...form, [k]: v }); setNotice(""); };
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const number = (k: NumberKey, label: string, min: number, max: number) => (
    <label className="grid gap-1 text-sm font-bold">{label}
      <input type="number" className="field" required min={min} max={max} value={form[k]} onChange={e => set(k, Number(e.target.value))} />
    </label>
  );

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form || !saved) return;
    if (form.read_only && !saved.read_only && !window.confirm("¿Activar solo lectura? Solo los administradores podrán publicar y comentar.")) return;
    if (form.report_block_min < form.report_flag_min || form.report_block_percent < form.report_flag_percent) {
      setError("El bloqueo debe ser igual o más estricto que la marca de poco fiable."); return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const out = await api<SiteSettings>("/admin/settings", { method: "PUT", json: form });
      setSaved(out); setForm(out); setNotice("Ajustes guardados.");
      window.dispatchEvent(new Event("klk:site-changed"));
    } catch (err) { setError(err instanceof Error ? err.message : "No se pudo guardar"); }
    setBusy(false);
  }

  return (
    <div>
      <h1 className="mb-1 text-3xl font-bold tracking-tight">Ajustes del sitio</h1>
      <p className="mb-5 text-sm text-muted">Los cambios se aplican al momento y quedan en la auditoría.</p>
      <form className="grid gap-4" onSubmit={save}>
        <section className="panel grid gap-3" aria-label="Acceso y avisos">
          <h2 className="text-lg font-bold">Acceso y avisos</h2>
          <label className="grid gap-1 text-sm font-bold">Aviso para todo el sitio (vacío = sin aviso)
            <input className="field" maxLength={200} value={form.announcement} onChange={e => set("announcement", e.target.value)} placeholder="Ej.: Mantenimiento el sábado a las 10 p. m." />
          </label>
          <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={form.registrations_open} onChange={e => set("registrations_open", e.target.checked)} /> Permitir crear cuentas nuevas</label>
          <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={form.read_only} onChange={e => set("read_only", e.target.checked)} /> Modo solo lectura (emergencia)</label>
        </section>
        <section className="panel grid gap-3" aria-label="Denuncias falsas">
          <h2 className="text-lg font-bold">Freno a denuncias falsas</h2>
          <p className="text-sm text-muted">Se mira lo resuelto en los últimos 30 días.</p>
          <div className="settings-grid">
            {number("report_daily_limit", "Denuncias máximas por día", 1, 100)}
            {number("report_flag_min", "Marcar: desde cuántas resueltas", 1, 50)}
            {number("report_flag_percent", "Marcar: % descartadas", 50, 100)}
            {number("report_block_min", "Bloquear: desde cuántas resueltas", 1, 100)}
            {number("report_block_percent", "Bloquear: % descartadas", 50, 100)}
          </div>
        </section>
        {error && <p role="alert" className="text-sm font-bold text-red">{error}</p>}
        {notice && <p role="status" className="text-sm font-bold">{notice}</p>}
        <div className="flex gap-2">
          <button className="btn btn-red" disabled={busy || !dirty}>Guardar ajustes</button>
          {dirty && <button type="button" className="btn btn-white" onClick={() => { setForm(saved); setError(""); }}>Deshacer</button>}
        </div>
      </form>
      <section className="panel mt-4 overflow-x-auto" aria-label="Roles y permisos">
        <h2 className="mb-2 text-lg font-bold">Roles y permisos</h2>
        <table className="roles-table">
          <thead><tr><th scope="col">Acción</th><th scope="col">Moderador</th><th scope="col">Fundador</th><th scope="col">Admin del sitio</th></tr></thead>
          <tbody>{ROLES.map(([action, ...who]) => (
            <tr key={action}><th scope="row">{action}</th>{who.map((yes, i) => <td key={i} className={yes ? "yes" : "no"}>{yes ? "Sí" : "No"}</td>)}</tr>
          ))}</tbody>
        </table>
      </section>
    </div>
  );
}
