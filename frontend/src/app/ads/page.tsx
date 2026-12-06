"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import SponsoredCard from "@/components/SponsoredCard";
import { useAuth } from "@/lib/auth";

export default function Ads() {
  const { user, ready } = useAuth();
  const [continued, setContinued] = useState(false);
  const [qaEnabled, setQaEnabled] = useState(false);
  useEffect(() => { void api<{ enabled: boolean }>("/ads/availability").then(s => setQaEnabled(s.enabled === true)).catch(() => {}); }, []);
  return <div className="ads-page grid gap-7 py-3 sm:py-7 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-x-12">
    <div className="lg:col-start-1 lg:row-start-1">
      <p className="mb-3 text-sm font-extrabold uppercase tracking-widest text-blue"><span aria-hidden="true">📣</span> KLKCHAN Ads</p>
      <h1 className="font-display text-3xl leading-tight sm:text-4xl">Anuncia tu negocio en las comunidades de KLKCHAN</h1>
      <p className="mt-4 text-lg text-muted">Tu negocio también tiene algo que contar. Acércate a las comunidades que comparten tus intereses.</p>
    </div>
    <section aria-labelledby="ads-access" className="sticker h-fit min-w-0 space-y-5 rounded-2xl bg-white p-5 sm:p-7 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-14">
      <span aria-hidden="true" className="inline-block rounded-xl bg-sun px-3 py-2 text-3xl">📣</span>
      <h2 id="ads-access" className="font-display text-2xl">Tu comunidad. Tu próximo cliente.</h2>
      <p className="text-muted">Accede a KLKCHAN Ads con tu cuenta de siempre.</p>
      {!ready ? <p role="status">Comprobando tu sesión…</p> : user ? <>
        {qaEnabled ? <Link className="btn btn-red w-full break-all" href="/ads/manage">Continuar como @{user.username}</Link> : <button className="btn btn-red w-full break-all" onClick={() => setContinued(true)}>Continuar como @{user.username}</button>}
        {continued && <p role="status" className="rounded-xl border-2 border-ink bg-paper p-4">Tu sesión está lista. La creación de campañas todavía no está disponible. No se ha publicado ningún anuncio ni realizado ningún cobro.</p>}
      </> : <div className="flex flex-col gap-3">
        <Link className="btn btn-red w-full" href="/login?next=/ads">Iniciar sesión</Link>
        <Link className="btn btn-white w-full" href="/register?next=/ads">Crear cuenta</Link>
      </div>}
      <p className="border-t-2 border-line pt-4 text-sm text-muted">{qaEnabled ? "Piloto exclusivo QA. Campañas con revisión y créditos de prueba; sin pagos reales." : "Conoce la vista previa de Ads. La publicación de campañas y los pagos aún no están disponibles."}</p>
    </section>
    <section aria-labelledby="ads-preview" className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-2">
      <h2 id="ads-preview" className="text-sm font-extrabold uppercase tracking-widest">Así podría verse tu anuncio · ejemplo</h2>
      <SponsoredCard company="Café del Patio" title="Una pausa con sabor a lo nuestro." image="/ads/coffee-example.svg" imageAlt="Ilustración de una taza de café junto a granos sobre una mesa amarilla" example />
    </section>
  </div>;
}
