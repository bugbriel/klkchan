"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import Trends from "./Trends";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2" aria-label="KLKChan, inicio">
      <span className="sticker-sm -rotate-3 rounded-lg bg-red px-2 py-0.5 font-display text-xl tracking-tight text-white">KLK</span>
      <span className="font-display text-xl tracking-tight text-ink">chan</span>
    </Link>
  );
}

const NAV = [
  { href: "/", label: "Inicio", icon: "🏠" },
  { href: "/explore", label: "Explorar", icon: "🔥" },
  { href: "/communities", label: "Comunidades", icon: "🏘️" },
  { href: "/ads", label: "Anunciar", icon: "📣" },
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
    <div className="mx-auto max-w-6xl px-3 pb-24 sm:px-4 lg:pb-8">
      <header className="sticky top-0 z-20 -mx-3 flex flex-wrap items-center gap-3 border-b-2 border-ink bg-paper/95 px-3 py-3 backdrop-blur sm:-mx-4 sm:px-4">
        <Logo />
        <p className="hidden text-sm font-semibold text-muted md:block">Aquí se habla de todo</p>
        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
          <div className="hidden lg:block"><Link href="/ads" className="btn btn-sun" aria-current={isAds ? "page" : undefined}><span aria-hidden="true">📣</span> Anunciar</Link></div>
          {ready && user ? (
            <>
              <Link href="/submit" className="btn btn-red">+ <span className="hidden sm:inline">Publicar</span></Link>
              <Link href="/notifications" className="btn btn-white relative" aria-label="Notificaciones">
                🔔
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

      <div className={`mt-5 grid gap-6 ${isAds ? "" : "lg:grid-cols-[13rem_minmax(0,1fr)_18rem]"}`}>
        <nav className={isAds ? "hidden" : "hidden lg:block"}>
          <ul className="sticky top-24 space-y-2">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link
                  href={n.href}
                  className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2 font-extrabold ${
                    active(n.href) ? "sticker-sm border-ink bg-sun" : "border-transparent hover:border-ink hover:bg-white"
                  }`}
                >
                  <span>{n.icon}</span>
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <main className="min-w-0">{children}</main>
        <aside className={isAds ? "hidden" : "hidden lg:block"}>
          <div className="sticky top-24"><Trends /></div>
        </aside>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t-2 border-ink bg-paper lg:hidden">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined} className={`flex flex-1 flex-col items-center py-2 text-xs font-extrabold ${active(n.href) ? "bg-sun" : ""}`}>
            <span className="text-lg" aria-hidden="true">{n.icon}</span>
            {n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
