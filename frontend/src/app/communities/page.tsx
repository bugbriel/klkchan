"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type Community } from "@/lib/api";
import { useAuth } from "@/lib/auth";

const KINDS = [
  { id: "", label: "Todas" },
  { id: "tema", label: "Temas" },
  { id: "provincia", label: "Provincias" },
  { id: "diaspora", label: "Diáspora" },
];

export default function Communities() {
  const { ready, user } = useAuth();
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");
  const [list, setList] = useState<Community[] | null>(null);

  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      const p = new URLSearchParams({ limit: "100" });
      if (kind) p.set("kind", kind);
      if (q) p.set("q", q);
      api<Community[]>(`/communities?${p}`).then(setList).catch(() => setList([]));
    }, 200);
    return () => clearTimeout(t);
  }, [kind, q, ready, user]);

  return (
    <div>
      <h1 className="mb-4 font-display text-2xl">🏘️ Comunidades</h1>
      <input className="field mb-3" placeholder="Buscar comunidad…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar comunidad" />
      <div className="mb-4 flex flex-wrap gap-2">
        {KINDS.map((k) => (
          <button key={k.id} onClick={() => setKind(k.id)} className={`btn ${kind === k.id ? "btn-sun" : "btn-white"}`}>{k.label}</button>
        ))}
        {user && <Link href="/communities/new" className="btn btn-red ml-auto">+ Crear</Link>}
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {list?.map((c) => (
          <li key={c.id}>
            <Link href={`/c/${c.slug}`} className="sticker-sm block h-full rounded-xl bg-white p-3 hover:bg-sun/30">
              <p className="font-extrabold">c/{c.slug}</p>
              <p className="line-clamp-2 text-sm text-muted">{c.description || c.name}</p>
              <p className="mt-1 text-xs font-bold">{c.member_count} miembros{c.is_member && " · ✅ Eres miembro"}</p>
            </Link>
          </li>
        ))}
      </ul>
      {list?.length === 0 && <p className="font-bold">No encontramos comunidades con eso.</p>}
    </div>
  );
}
