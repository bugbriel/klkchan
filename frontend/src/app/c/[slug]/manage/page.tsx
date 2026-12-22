"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, type Community, type CommunityTeam } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { notifyCommunitiesChanged } from "@/lib/communities";

export default function ManageCommunity() {
  const { slug } = useParams<{ slug: string }>();
  const { ready } = useAuth();
  const [c, setC] = useState<Community | null>(null);
  const [team, setTeam] = useState<CommunityTeam | null>(null);
  const [description, setDescription] = useState("");
  const [rules, setRules] = useState("");
  const [anon, setAnon] = useState(true);
  const [username, setUsername] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const comm = await api<Community>(`/communities/${slug}`);
      setC(comm); setDescription(comm.description); setRules((comm.rules ?? []).join("\n")); setAnon(comm.allow_anonymous);
      if (comm.can_manage) setTeam(await api<CommunityTeam>(`/communities/${slug}/team`));
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo cargar"); }
  }, [slug]);
  useEffect(() => { if (ready) void load(); }, [ready, load]);

  async function run(fn: () => Promise<void>, ok: string) {
    setBusy(true); setError(""); setNotice("");
    try { await fn(); setNotice(ok); notifyCommunitiesChanged(); } catch (e) { setError(e instanceof Error ? e.message : "No se pudo completar la acción"); }
    setBusy(false);
  }

  if (error && !c) return <p role="alert" className="panel font-bold text-red">{error}</p>;
  if (!c || (c.can_manage && !team && !error)) return <div role="status" className="h-28 animate-pulse rounded-2xl border border-line bg-white"><span className="sr-only">Cargando</span></div>;
  if (!c.can_manage || !team) return (
    <div className="panel">
      <h1 className="text-xl font-bold">Gestionar c/{c.slug}</h1>
      <p className="mt-2 text-sm">Solo el fundador de la comunidad puede cambiar las reglas y nombrar moderadores. Como moderador puedes revisar denuncias y eliminar contenido desde <Link href="/admin/moderation" className="font-bold text-red">Moderación</Link>.</p>
    </div>
  );

  return (
    <div className="grid gap-4">
      <div>
        <Link href={`/c/${c.slug}`} className="text-sm font-bold text-red">← c/{c.slug}</Link>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Gestionar c/{c.slug}</h1>
        <p className="text-sm text-muted">Solo el fundador ve esta página. Los moderadores no pueden cambiar las reglas ni nombrar a otros moderadores.</p>
      </div>
      {notice && <p role="status" className="text-sm font-bold">{notice}</p>}
      {error && <p role="alert" className="text-sm font-bold text-red">{error}</p>}

      <form className="panel grid gap-3" onSubmit={e => { e.preventDefault(); void run(async () => {
        const out = await api<Community>(`/communities/${slug}`, { method: "PATCH", json: { description, rules: rules.split("\n").map(r => r.trim()).filter(Boolean), allow_anonymous: anon } });
        setC(out); setRules((out.rules ?? []).join("\n"));
      }, "Cambios guardados."); }}>
        <h2 className="text-lg font-bold">Descripción y reglas</h2>
        <label className="grid gap-1 text-sm font-bold">Descripción
          <textarea className="field" rows={2} maxLength={500} value={description} onChange={e => setDescription(e.target.value)} />
        </label>
        <label className="grid gap-1 text-sm font-bold">Reglas (una por línea, hasta 15)
          <textarea className="field" rows={6} value={rules} onChange={e => setRules(e.target.value)} placeholder={"Respeto ante todo\nSin spam"} />
        </label>
        <label className="flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" checked={anon} onChange={e => setAnon(e.target.checked)} /> Permitir publicaciones y comentarios anónimos
        </label>
        <button className="btn btn-red w-fit" disabled={busy}>Guardar cambios</button>
      </form>

      <section className="panel grid gap-3" aria-label="Moderadores">
        <h2 className="text-lg font-bold">Equipo de moderación</h2>
        <p className="text-sm text-muted">Un moderador puede revisar denuncias y eliminar contenido de esta comunidad. Nada más.</p>
        <ul className="grid gap-1">
          {team.members.map(m => (
            <li key={m.username} className="flex items-center gap-2 text-sm">
              <strong>@{m.username}</strong>
              <span className="role-badge">{m.role === "admin" ? "Fundador" : "Moderador"}</span>
              {m.role === "moderator" && (
                <button className="btn btn-white" disabled={busy} aria-label={`Quitar a @${m.username} como moderador`}
                  onClick={() => run(async () => setTeam(await api<CommunityTeam>(`/communities/${slug}/moderators/${m.username}`, { method: "DELETE" })), `@${m.username} ya no es moderador.`)}>Quitar</button>
              )}
            </li>
          ))}
        </ul>
        <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); const u = username.replace(/^@/, ""); void run(async () => { setTeam(await api<CommunityTeam>(`/communities/${slug}/moderators`, { method: "POST", json: { username: u } })); setUsername(""); }, `@${u} ahora es moderador.`); }}>
          <input className="field" style={{ maxWidth: 260 }} required maxLength={25} aria-label="Usuario a nombrar moderador" placeholder="Nombre de usuario" value={username} onChange={e => setUsername(e.target.value)} />
          <button className="btn btn-red" disabled={busy || !username.trim()}>Nombrar moderador</button>
        </form>
      </section>
    </div>
  );
}
