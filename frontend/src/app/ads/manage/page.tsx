"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { plural } from "@/lib/plural";
import { api, ApiError, type Community } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { type Campaign, type Company, type Metrics, statusLabel } from "@/lib/ads";
import SponsoredCard from "@/components/SponsoredCard";

function localDate(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function emptyForm() {
  return { title: "", image_url: "", destination_url: "", community_ids: [] as number[], starts_at: localDate(new Date()), ends_at: localDate(new Date(Date.now() + 86400000)), budget_credits: 10 };
}

export default function AdsManager() {
  const { user, ready } = useAuth();
  const [company, setCompany] = useState<Company | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [metrics, setMetrics] = useState<Record<number, Metrics>>({});
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<Campaign | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const status = await api<{ enabled: boolean }>("/ads/availability");
    setEnabled(status.enabled);
    if (!status.enabled) return;
    try {
      const business = await api<Company>("/ads/company");
      setCompany(business);
      setCampaigns(await api<Campaign[]>("/ads/campaigns"));
    } catch (e) { if (e instanceof ApiError && e.status === 404) setCompany(null); else throw e; }
    setCommunities(await api<Community[]>("/communities?limit=100"));
  }, []);
  useEffect(() => { if (ready && user) void load().catch(e => setError(e.message)).finally(() => setLoaded(true)); }, [load, ready, user]);
  async function action(work: () => Promise<void>) {
    setBusy(true); setError(""); setMessage("");
    try { await work(); } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    await action(async () => {
      const json = { ...form, starts_at: new Date(form.starts_at).toISOString(), ends_at: new Date(form.ends_at).toISOString(), ...(editing ? { expected_revision: editing.revision } : {}) };
      await api(`/ads/campaigns${editing ? `/${editing.id}` : ""}`, { method: editing ? "PUT" : "POST", json });
      setEditing(null); setForm(emptyForm()); setMetrics({}); await load(); setMessage("Borrador guardado. Envíalo a revisión para solicitar su publicación en QA.");
    });
  }
  function edit(c: Campaign) {
    setEditing(c);
    setForm({ title: c.title, image_url: c.image_url, destination_url: c.destination_url, community_ids: c.community_ids, starts_at: localDate(new Date(c.starts_at)), ends_at: localDate(new Date(c.ends_at)), budget_credits: c.budget_credits });
    document.getElementById("campaign-title")?.focus();
  }
  async function transition(c: Campaign, verb: string) {
    await action(async () => { await api(`/ads/campaigns/${c.id}/${verb}`, { method: "POST", json: { expected_revision: c.revision } }); await load(); });
  }
  if (!ready) return <p role="status">Comprobando sesión…</p>;
  if (!user) return <Link href="/login?next=/ads" className="btn btn-red">Iniciar sesión para gestionar Ads</Link>;
  return <div className="ads-page space-y-6 py-5">
    <h1 className="font-display text-3xl">Mis campañas · QA</h1>
    <p>Solo créditos ficticios. Cada cuenta única cuesta 1 crédito por campaña, aunque vea anuncios en varias comunidades o dispositivos.</p>
    {user.is_admin && <Link href="/ads/review" className="btn btn-sun">Revisar campañas</Link>}
    {error && <p role="alert" className="font-bold text-red">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!loaded ? <p role="status">Cargando…</p> : !enabled ? <p>El piloto de campañas está desactivado en este entorno.</p> : !company ?
      <form className="sticker max-w-lg space-y-4 rounded-2xl bg-white p-5" onSubmit={e => { e.preventDefault(); void action(async () => { await api("/ads/company", { method: "POST", json: { name } }); await load(); }); }}>
        <h2 className="text-xl font-bold">Crear perfil de empresa</h2>
        <label className="block">Nombre de empresa<input className="field" required minLength={2} maxLength={80} value={name} onChange={e => setName(e.target.value)} /></label>
        <button className="btn btn-red" disabled={busy}>Crear empresa</button>
      </form> : <>
      <p className="sticker rounded-xl bg-sun p-4 font-bold">{company.name} · Saldo de prueba: {plural(company.balance_credits, "crédito")}. Empresa #{company.id}</p>
      <p className="text-sm text-muted">Solicita una recarga de prueba a un administrador QA. No hay cobros reales.</p>
      <form onSubmit={save} className="sticker grid gap-4 rounded-2xl bg-white p-5 sm:grid-cols-2">
        <h2 className="text-xl font-bold sm:col-span-2">{editing ? `Editar campaña #${editing.id}` : "Nueva campaña"}</h2>
        {editing && <p className="sm:col-span-2">Guardar cualquier cambio retira la aprobación anterior y exige otra revisión.</p>}
        <label className="block sm:col-span-2">Título<input id="campaign-title" className="field" required minLength={3} maxLength={200} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
        <label className="block">URL de imagen<input type="url" className="field" required maxLength={1000} value={form.image_url} onChange={e => setForm({ ...form, image_url: e.target.value })} /></label>
        <label className="block">Enlace del anuncio<input type="url" className="field" required maxLength={1000} value={form.destination_url} onChange={e => setForm({ ...form, destination_url: e.target.value })} /></label>
        <label className="block">Inicio (hora local)<input type="datetime-local" className="field" required value={form.starts_at} onChange={e => setForm({ ...form, starts_at: e.target.value })} /></label>
        <label className="block">Fin (hora local)<input type="datetime-local" className="field" required value={form.ends_at} onChange={e => setForm({ ...form, ends_at: e.target.value })} /></label>
        <label className="block">Presupuesto en créditos QA<input type="number" className="field" required min={Math.max(1, editing?.spent_credits ?? 0)} max={1000000} step={1} value={form.budget_credits} onChange={e => setForm({ ...form, budget_credits: Number(e.target.value) })} /></label>
        <fieldset className="max-h-52 overflow-auto rounded-xl border-2 border-ink p-3 sm:col-span-2"><legend className="px-2 font-bold">Comunidades (elige al menos una)</legend>
          <div className="grid gap-2 sm:grid-cols-2">{communities.map(c => <label key={c.id} className="flex gap-2"><input type="checkbox" checked={form.community_ids.includes(c.id)} onChange={e => setForm({ ...form, community_ids: e.target.checked ? [...form.community_ids, c.id] : form.community_ids.filter(id => id !== c.id) })} />{c.name}</label>)}</div>
        </fieldset>
        <div className="flex flex-wrap gap-3 sm:col-span-2"><button className="btn btn-red" disabled={busy || !form.community_ids.length}>Guardar borrador</button>{editing && <button type="button" className="btn btn-white" onClick={() => { setEditing(null); setForm(emptyForm()); }}>Cancelar edición</button>}</div>
      </form>
      <h2 className="font-display text-2xl">Campañas guardadas</h2>
      {campaigns.length === 0 && <p>Aún no tienes campañas.</p>}
      {campaigns.map(c => <article key={c.id} className="sticker space-y-3 rounded-2xl bg-white p-5">
        <h3 className="text-xl font-bold">{c.title}</h3><p>{statusLabel[c.status]} · Revisión {c.revision} · Consumo {c.spent_credits}/{plural(c.budget_credits, "crédito")}</p>
        {c.review_note && <p>Revisión: {c.review_note}</p>}
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-white" disabled={busy} onClick={() => edit(c)}>Editar campaña #{c.id}</button>
          {(c.status === "draft" || c.status === "rejected") && <button className="btn btn-red" disabled={busy} onClick={() => transition(c, "submit")}>Enviar a revisión</button>}
          {c.status === "approved" && <button className="btn btn-white" disabled={busy} onClick={() => transition(c, "pause")}>Pausar</button>}
          {c.status === "paused" && <button className="btn btn-white" disabled={busy} onClick={() => transition(c, "resume")}>Reanudar</button>}
          <button className="btn btn-sun" disabled={busy} onClick={() => action(async () => { const m = await api<Metrics>(`/ads/campaigns/${c.id}/metrics`); await load(); setMetrics(old => ({ ...old, [c.id]: m })); })}>Ver métricas #{c.id}</button>
        </div>
        {metrics[c.id] && <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[["Impresiones", metrics[c.id].impressions], ["Cuentas únicas", metrics[c.id].unique_accounts], ["Clics", metrics[c.id].clicks], ["Créditos consumidos", metrics[c.id].spent_credits]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd className="text-2xl font-bold">{value}</dd></div>)}</dl>}
        <details><summary className="cursor-pointer font-bold underline">Vista previa (no cuenta impresiones)</summary><div className="mt-3 max-w-xl"><SponsoredCard company={company.name} title={c.title} image={c.image_url} imageAlt={`Vista previa de ${c.title}`} example /></div></details>
      </article>)}
    </>}
  </div>;
}
