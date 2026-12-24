"use client";
import Link from "next/link";
import { useI18n } from "@/lib/i18n-client";

const links = [{ href: "/rules", label: "Reglas de KLKCHAN" }, { href: "/privacy", label: "Política de privacidad" }, { href: "/terms", label: "Acuerdo del usuario" }];
export default function PolicyLinks({ path }: { path: string }) {
  const { t, lang, setLang } = useI18n();
  const other = lang === "en" ? "es" : "en";
  return <section className="policy-links" aria-label={t("Acerca de KLKCHAN")}>
    <h2 className="side-heading">{t("Acerca de KLKCHAN")}</h2>
    <ul>{links.map(link => <li key={link.href}><Link href={link.href} className="nav-item" aria-current={path === link.href ? "page" : undefined}>{t(link.label)}</Link></li>)}</ul>
    <button type="button" className="nav-item language-switch" lang={other} onClick={() => setLang(other)}>{other === "es" ? "Ver en español" : "View in English"}</button>
  </section>;
}
