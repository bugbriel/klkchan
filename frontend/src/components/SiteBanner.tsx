"use client";
import { useI18n } from "@/lib/i18n-client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Site = { announcement: string; registrations_open: boolean; read_only: boolean };

export default function SiteBanner() {
  const path = usePathname();
  const { t } = useI18n();
  const [site, setSite] = useState<Site | null>(null);
  useEffect(() => {
    const load = () => { api<Site>("/site").then(setSite).catch(() => {}); };
    load();
    window.addEventListener("klk:site-changed", load); // Ajustes avisa al guardar
    window.addEventListener("klk:retry-network", load);
    return () => { window.removeEventListener("klk:site-changed", load); window.removeEventListener("klk:retry-network", load); };
  }, [path]);
  if (!site) return null;
  const notes = [
    site.announcement,
    site.read_only ? t("El sitio está en modo solo lectura: por ahora no se puede publicar ni comentar.") : "",
    !site.registrations_open && path === "/register" ? t("El registro de cuentas nuevas está cerrado por ahora.") : "",
  ].filter(Boolean);
  if (!notes.length) return null;
  return <div role="status" className="site-banner">{notes.map(n => <p key={n}>{n}</p>)}</div>;
}
