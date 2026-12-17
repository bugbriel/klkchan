"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import Trends from "./Trends";
import Icon, { type IconName } from "./Icon";
import SearchBox from "./SearchBox";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2" aria-label="KLKChan, inicio">
      <span className="sticker-sm -rotate-3 rounded-lg bg-red px-2 py-0.5 font-display text-xl tracking-tight text-white">KLK</span>
      <span className="font-display text-xl tracking-tight text-ink">chan</span>
    </Link>
  );
}

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Inicio", icon: "home" },
  { href: "/explore", label: "Explorar", icon: "explore" },
  { href: "/communities", label: "Comunidades", icon: "communities" },
  { href: "/ads", label: "Anunciar", icon: "megaphone" },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const isAds = path === "/ads" || path.startsWith("/ads/");
  const { user, ready, logout } = useAuth();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!user) { setUnread(0); return; }
    api<{ count: number }>("/notifications/unread-count").then((r) => setUnread(r.count)).catch(() => {});
  }, [user, path]);

  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <div className={`site-shell ${path === "/" ? "home-shell" : ""}`}>
      <a href="#main-content" className="skip-link">Saltar al contenido</a>
      <header className="site-header">
        <Logo />
        <p className="hidden text-sm font-semibold text-muted md:block">Aquí se habla de todo</p>
        <SearchBox />
        <div className="header-actions">
          {path !== "/" && <div className="hidden lg:block"><Link href="/ads" className="btn btn-white" aria-current={isAds ? "page" : undefined}><Icon name="megaphone" /> Anunciar</Link></div>}
          {ready && user ? (
            <>
              <Link href="/submit" className="btn btn-red" aria-label="Publicar"><Icon name="plus" /><span className="hidden sm:inline">Publicar</span></Link>
              <Link href="/notifications" className="btn btn-white relative" aria-label="Notificaciones">
                <Icon name="bell" />
                {unread > 0 && (
                  <span className="absolute -right-2 -top-2 min-w-5 rounded-full border-2 border-ink bg-sun px-1 text-center text-xs font-black">{unread}</span>
                )}
              </Link>
              <Link href={`/u/${user.username}`} className="btn btn-sun">@{user.username}</Link>
              <Link href="/change-password" className="text-sm font-bold underline">Contraseña</Link>
              <button onClick={logout} className="text-sm font-bold text-muted underline">Salir</button>
            </>
          ) : ready ? (
            <>
              <Link href="/login" className="btn btn-white">Entrar</Link>
              <Link href="/register" className="btn btn-red">Crear cuenta</Link>
            </>
          ) : null}
        </div>
      </header>

      <div className={`site-layout ${isAds ? "ads-layout" : ""}`}>
        <nav aria-label="Navegación principal" className={isAds ? "hidden" : "desktop-nav"}>
          <ul className="sticky top-24 space-y-2">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={active(n.href) ? "page" : undefined}
                  className="nav-item"
                >
                  <Icon name={n.icon} />
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <main id="main-content" className="min-w-0">{children}</main>
        <aside className={isAds ? "hidden" : "desktop-trends"}>
          <div className="sticky top-24"><Trends /></div>
        </aside>
      </div>

      <nav aria-label="Navegación móvil" className="mobile-nav">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined} className="nav-item">
            <Icon name={n.icon} />
            {n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
