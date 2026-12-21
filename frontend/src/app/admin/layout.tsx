"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type ModStats } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import Icon, { type IconName } from "@/components/Icon";

const VIEWS: { href: string; label: string; icon: IconName; adminOnly: boolean }[] = [
  { href: "/admin", label: "Resumen", icon: "home", adminOnly: true },
  { href: "/admin/moderation", label: "Moderación", icon: "flag", adminOnly: false },
  { href: "/admin/content", label: "Contenido", icon: "text", adminOnly: true },
  { href: "/admin/communities", label: "Comunidades", icon: "explore", adminOnly: true },
  { href: "/admin/users", label: "Usuarios", icon: "communities", adminOnly: true },
  { href: "/admin/ads", label: "Anuncios", icon: "megaphone", adminOnly: true },
  { href: "/admin/settings", label: "Ajustes", icon: "key", adminOnly: true },
  { href: "/admin/audit", label: "Auditoría", icon: "clock", adminOnly: true },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, ready } = useAuth();
  const path = usePathname();
  const [isMod, setIsMod] = useState<boolean | null>(null);
  useEffect(() => {
    if (!ready || !user) return;
    if (user.is_admin) { setIsMod(true); return; }
    api<ModStats>("/moderation/stats").then(() => setIsMod(true)).catch(() => setIsMod(false));
  }, [ready, user]);

  if (ready && !user) return <p className="font-bold"><Link href="/login" className="text-red underline">Inicia sesión</Link> para entrar al panel.</p>;
  if (!ready || (!user?.is_admin && isMod === null)) return <div className="h-32 animate-pulse rounded-2xl border border-line bg-white" role="status" aria-label="Cargando panel" />;
  if (!user?.is_admin && !isMod) return <p className="font-bold" role="alert">Esta sección es solo para administradores y moderadores.</p>;
  if (!user?.is_admin && (path === "/admin" || path === "/admin/ads" || path.startsWith("/admin/users") || path.startsWith("/admin/communities") || path.startsWith("/admin/content") || path.startsWith("/admin/settings") || path.startsWith("/admin/audit"))) {
    return <p className="font-bold" role="alert">Esta vista es solo para administradores del sitio. <Link href="/admin/moderation" className="text-red underline">Ir a Moderación</Link></p>;
  }

  const items = VIEWS.filter(v => user?.is_admin || !v.adminOnly);
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));
  return (
    <div className="admin-shell">
      <nav aria-label="Panel de administración" className="admin-nav">
        <h2 className="side-heading">{user?.is_admin ? "Administración" : "Moderación"}</h2>
        <ul>
          {items.map(v => (
            <li key={v.href}>
              <Link href={v.href} className="nav-item" aria-current={active(v.href) ? "page" : undefined}><Icon name={v.icon} />{v.label}</Link>
            </li>
          ))}
        </ul>
      </nav>
      <section className="admin-content">{children}</section>
    </div>
  );
}
