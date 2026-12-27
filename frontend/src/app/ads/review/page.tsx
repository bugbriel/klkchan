"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { plural } from "@/lib/plural";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Campaign } from "@/lib/ads";
import SponsoredCard from "@/components/SponsoredCard";

export default function AdsReview() {
  const { user, ready } = useAuth();
  const [queue, setQueue] = useState<Campaign[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [credits, setCredits] = useState(10);
  const grantKey = useRef<string | null>(null);
  const load = useCallback(async () => setQueue(await api<Campaign[]>("/ads/admin/reviews")), []);
  useEffect(() => { if (ready && user?.is_admin) void load().catch(e => setError(e.message)); }, [load, ready, user]);
  async function act(work: () => Promise<void>) {
    setBusy(true); setError(""); setMessage("");
    try { await work(); } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  if (!ready) return <p role="status">Comprobando permisos…</p>;
  if (!user?.is_admin) return <p>Se requiere un administrador global autorizado. <Link href="/ads" className="underline">Volver a Ads</Link></p>;
  return <div className="ads-page space-y-5 py-5">
    <h1 className="font-display text-3xl">Revisión de campañas · QA</h1>
    <p>Solo se aprueba la revisión mostrada. No puedes aprobar tus propias campañas.</p>
    {error && <p role="alert" className="text-red">{error}</p>}{message && <p role="status">{message}</p>}
    <form className="sticker flex flex-wrap items-end gap-3 rounded-xl bg-white p-4" onSubmit={e => { e.preventDefault(); void act(async () => {
      grantKey.current ??= crypto.randomUUID();
      await api(`/ads/admin/companies/${companyId}/test-credit`, { method: "POST", json: { credits, request_id: grantKey.current } });
      grantKey.current = null; setMessage("Créditos ficticios asignados. No se ha realizado ningún pago real.");
    }); }}>
      <label>Empresa #<input className="field" type="number" required min={1} value={companyId} onChange={e => { setCompanyId(e.target.value); grantKey.current = null; }} /></label>
      <label>Créditos QA<input className="field" type="number" required min={1} max={1000000} step={1} value={credits} onChange={e => { setCredits(Number(e.target.value)); grantKey.current = null; }} /></label>
      <button className="btn btn-sun" disabled={busy}>Asignar saldo de prueba</button>
    </form>
    <label className="block">Nota de revisión<input className="field" maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></label>
    <button className="btn btn-white" disabled={busy} onClick={() => act(load)}>Actualizar cola</button>
    {!queue.length && <p>No hay campañas pendientes.</p>}
    {queue.map(c => <section key={c.id} className="sticker space-y-3 rounded-2xl bg-white p-5">
      <h2 className="text-xl font-bold">Campaña #{c.id} · Empresa #{c.company_id} · Revisión {c.revision}</h2>
      <p>Comunidades: {c.community_ids.join(", ")} · {new Date(c.starts_at).toLocaleString()} — {new Date(c.ends_at).toLocaleString()} · {plural(c.budget_credits, "crédito")}</p>
      <p className="break-all">Destino a revisar: <a href={c.destination_url} target="_blank" rel="noopener noreferrer" className="underline">{c.destination_url}</a></p>
      <div className="max-w-xl"><SponsoredCard company={c.company} title={c.title} image={c.image_url} imageAlt="Vista previa para revisión" example /></div>
      <div className="flex gap-3">{([['approve', 'Aprobar en QA'], ['reject', 'Rechazar']] as const).map(([decision, label]) => <button key={decision} className="btn btn-white" disabled={busy} onClick={() => act(async () => {
        await api(`/ads/admin/campaigns/${c.id}/review`, { method: "POST", json: { decision, note, expected_revision: c.revision } }); await load();
      })}>{label}</button>)}</div>
    </section>)}
  </div>;
}
