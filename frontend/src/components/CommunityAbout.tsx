"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, type Community } from "@/lib/api";
import { useAuth } from "@/lib/auth";

const RULES = [
  "Respeto ante todo: sin insultos ni acoso.",
  "Nada de datos personales de terceros (doxxing).",
  "Evita el spam y la autopromoción excesiva.",
  "Etiqueta bien tu publicación con #hashtags.",
];

export default function CommunityAbout({ slug }: { slug: string }) {
  const { user, ready } = useAuth();
  const [c, setC] = useState<Community | null>(null);
  const load = useCallback(() => { api<Community>(`/communities/${slug}`).then(setC).catch(() => setC(null)); }, [slug]);
  useEffect(() => { if (ready) load(); }, [ready, load, user]);
  if (!c) return null;
  return (
    <>
      <section className="trend-panel" aria-label={`Acerca de c/${c.slug}`}>
        <h2>Acerca de c/{c.slug}</h2>
        <p className="mt-2 text-sm">{c.description || c.name}</p>
        <dl className="about-stats">
          <div><dt>Miembros</dt><dd>{c.member_count}</dd></div>
          <div><dt>Tipo</dt><dd className="capitalize">{c.kind}</dd></div>
          <div><dt>Anónimos</dt><dd>{c.allow_anonymous ? "Sí" : "No"}</dd></div>
        </dl>
        {!c.archived && <Link href={`/submit?c=${c.slug}`} className="btn btn-red mt-3 w-full">Crear publicación</Link>}
      </section>
      <section className="trend-panel" aria-label="Reglas">
        <h2>Reglas de la comunidad</h2>
        <ol className="rules-list">{(c.rules?.length ? c.rules : RULES).map((r, i) => <li key={i}>{r}</li>)}</ol>
        {c.can_manage && <Link href={`/c/${c.slug}/manage`} className="btn btn-white mt-3 w-full">Gestionar comunidad</Link>}
      </section>
    </>
  );
}
