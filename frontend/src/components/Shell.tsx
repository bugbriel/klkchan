"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import NotificationBell from "./NotificationBell";
import ChatLink from "./ChatLink";
import { useAuth } from "@/lib/auth";
import Trends from "./Trends";
import Icon, { type IconName } from "./Icon";
import SearchBox from "./SearchBox";
import CommunityAbout from "./CommunityAbout";
import MyCommunities from "./MyCommunities";
import PolicyLinks from "./PolicyLinks";
import { usePrefs } from "@/lib/prefs";
import ProfileMenu from "./ProfileMenu";
import SiteBanner from "./SiteBanner";
import OfflineBanner from "./OfflineBanner";
import { useEffect, useState } from "react";

export function Logo() {
  const { t } = useI18n();
  return (
    <Link href="/" className="flex items-center gap-2" aria-label={t("KLKChan, inicio")}>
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
  const { t } = useI18n();
  const isAds = path === "/ads" || path.startsWith("/ads/");
  const wide = isAds || path === "/admin" || path.startsWith("/admin/");
  const { user, ready } = useAuth();
  const { theme, toggleTheme } = usePrefs();
  const communitySlug = /^\/c\/([^/]+)/.exec(path)?.[1];
  const [panel, setPanel] = useState<"profile" | "notifications" | null>(null);
  const [postCreated, setPostCreated] = useState(false);
  useEffect(() => { setPanel(null); }, [path, user?.id]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const created = () => { setPostCreated(true); if (timer) clearTimeout(timer); timer = setTimeout(() => setPostCreated(false), 6000); };
    window.addEventListener("klk:post-created", created);
    return () => { window.removeEventListener("klk:post-created", created); if (timer) clearTimeout(timer); };
  }, []);

  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <div className={`site-shell ${path === "/" ? "home-shell" : ""}`}>
      <a href="#main-content" className="skip-link">{t("Saltar al contenido")}</a>
      <header className="site-header">
        <Logo />
        <p className="hidden text-sm font-semibold text-muted md:block">{t("Aquí se habla de todo")}</p>
        <SearchBox />
        <div className="header-actions">
          <button onClick={toggleTheme} className="icon-btn theme-toggle" aria-label={t(theme === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro")} title={t(theme === "dark" ? "Tema claro" : "Tema oscuro")}><Icon name={theme === "dark" ? "sun" : "moon"} /></button>
          {path !== "/" && <div className="hidden lg:block"><Link href="/ads" className="btn btn-white" aria-current={isAds ? "page" : undefined}><Icon name="megaphone" /> {t("Anunciar")}</Link></div>}
          {ready && user ? (
            <>
              <Link href="/submit" className="btn btn-red" aria-label={t("Publicar")}><Icon name="plus" /><span className="hidden sm:inline">{t("Publicar")}</span></Link>
              <ChatLink />
              <NotificationBell open={panel === "notifications"} setOpen={value => setPanel(value ? "notifications" : null)} />
              <ProfileMenu user={user} open={panel === "profile"} setOpen={value => setPanel(value ? "profile" : null)} />
            </>
          ) : ready ? (
            <>
              <Link href="/login" className="btn btn-white">{t("Entrar")}</Link>
              <Link href="/register" className="btn btn-red">{t("Crear cuenta")}</Link>
            </>
          ) : null}
        </div>
      </header>

      <div className={`site-layout ${wide ? "ads-layout" : ""}`}>
        <nav aria-label={t("Navegación principal")} className={wide ? "hidden" : "desktop-nav"}>
          <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto"><ul className="space-y-2">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={active(n.href) ? "page" : undefined}
                  className="nav-item"
                >
                  <Icon name={n.icon} />
                  {t(n.label)}
                </Link>
              </li>
            ))}
            {ready && user && (
              <li>
                <Link href="/saved" aria-current={active("/saved") ? "page" : undefined} className="nav-item"><Icon name="bookmark" />{t("Guardados")}</Link>
              </li>
            )}
          </ul>
          {ready && user && <MyCommunities />}
          <PolicyLinks path={path} />
          </div>
        </nav>
        <main id="main-content" className="min-w-0"><OfflineBanner /><SiteBanner />
          {postCreated && <div role="status" className="site-banner"><p>{t("Tu publicación se creó correctamente.")}</p><button type="button" className="btn btn-white mt-2" onClick={() => setPostCreated(false)}>{t("Cerrar")}</button></div>}
          {children}
        </main>
        <aside className={wide ? "hidden" : "desktop-trends"}>
          <div className="sticky top-24 max-h-[calc(100vh-7rem)] space-y-4 overflow-y-auto"><div id="aside-slot" className="empty:hidden" />{communitySlug && <CommunityAbout slug={communitySlug} />}<Trends /></div>
        </aside>
      </div>

      <div className="mobile-policy-links"><PolicyLinks path={path} /></div>
      <nav aria-label={t("Navegación móvil")} className="mobile-nav">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined} className="nav-item">
            <Icon name={n.icon} />
            {t(n.label)}
          </Link>
        ))}
        {ready && user && <Link href="/saved" aria-current={active("/saved") ? "page" : undefined} className="nav-item"><Icon name="bookmark" />{t("Guardados")}</Link>}
      </nav>
    </div>
  );
}
