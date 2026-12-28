"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n-client";
import { SETTINGS_TABS, useAccount } from "@/lib/settings";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const { user, ready } = useAuth();
  const account = useAccount();
  const { t } = useI18n();
  const path = usePathname();
  const router = useRouter();
  // Solo al llegar sin sesión. Si se cierra después, se avisa sin quitar lo que se estaba escribiendo.
  const guest = ready && !account;
  useEffect(() => { if (guest) router.replace(`/login?next=${path}`); }, [guest, path, router]);

  if (!account) return <div role="status" className="h-32 animate-pulse rounded-2xl border border-line bg-white"><span className="sr-only">{t("Cargando…")}</span></div>;
  return (
    <div className="settings">
      <h1 className="text-3xl font-bold tracking-tight">{t("Ajustes")}</h1>
      <nav aria-label={t("Secciones de ajustes")} className="settings-tabs">
        {SETTINGS_TABS.map(tab => <Link key={tab.href} href={tab.href} aria-current={path === tab.href ? "page" : undefined}>{t(tab.label)}</Link>)}
      </nav>
      {/* En Cuenta lo explica el propio formulario de contraseña. */}
      {!user && path !== "/settings/account" && <p role="alert" className="panel text-sm font-bold">{t("Tu sesión se cerró.")} <Link href={`/login?next=${path}`} className="text-red underline">{t("Inicia sesión")}</Link></p>}
      {children}
    </div>
  );
}
