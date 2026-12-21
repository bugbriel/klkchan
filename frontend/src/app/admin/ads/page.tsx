"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type AdminOverview } from "@/lib/api";

export default function AdminAds() {
  const [pending, setPending] = useState<number | null>(null);
  useEffect(() => { api<AdminOverview>("/admin/overview").then(o => setPending(o.pending_campaigns)).catch(() => setPending(null)); }, []);
  return (
    <div>
      <h1 className="mb-1 text-3xl font-bold tracking-tight">Anuncios</h1>
      <p className="mb-5 text-sm text-muted">Revisión de campañas y créditos de prueba del piloto de anuncios.</p>
      <div className="panel flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="stat-label">Campañas pendientes de revisión</p>
          <strong className="stat-value">{pending ?? "—"}</strong>
        </div>
        <Link href="/ads/review" className="btn btn-red">Abrir revisión de campañas</Link>
      </div>
      <p className="mt-3 text-xs text-muted">El piloto no cobra dinero real: los créditos son de prueba.</p>
    </div>
  );
}
