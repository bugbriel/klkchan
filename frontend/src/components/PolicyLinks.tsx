import Link from "next/link";

const links = [{ href: "/rules", label: "Reglas de KLKCHAN" }, { href: "/privacy", label: "Política de privacidad" }, { href: "/terms", label: "Acuerdo del usuario" }];
export default function PolicyLinks({ path }: { path: string }) {
  return <section className="policy-links" aria-label="Acerca de KLKCHAN">
    <h2 className="side-heading">Acerca de KLKCHAN</h2>
    <ul>{links.map(link => <li key={link.href}><Link href={link.href} className="nav-item" aria-current={path === link.href ? "page" : undefined}>{link.label}</Link></li>)}</ul>
  </section>;
}
