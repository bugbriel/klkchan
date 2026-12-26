"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type Community } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useCommunitiesVersion } from "@/lib/communities";

const RULES = [
  "Respeto ante todo: sin insultos ni acoso.",
  "Nada de datos personales de terceros (doxxing).",
  "Evita el spam y la autopromoción excesiva.",
  "Etiqueta bien tu publicación con #hashtags.",
];

const KINDS: Record<string, string> = { tema: "Tema", provincia: "Provincia", municipio: "Municipio", diaspora: "Diáspora" };

export default function CommunityAbout({ slug }: { slug: string }) {
  const { user, ready } = useAuth();
  const { t } = useI18n();
  const [c, setC] = useState<Community | null>(null);
  const version = useCommunitiesVersion();
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    api<Community>(`/communities/${slug}`, { signal: controller.signal })
      .then((r) => { if (!controller.signal.aborted) setC(r); })
      .catch(() => { if (!controller.signal.aborted) setC(null); });
    return () => controller.abort();
  }, [slug, ready, user, version]);
  if (!c || c.slug !== slug.toLowerCase()) return null;
  return (
    <>
      <section className="trend-panel" aria-label={t("Acerca de c/{slug}", { slug: c.slug })}>
        <h2>{t("Acerca de c/{slug}", { slug: c.slug })}</h2>
        <p className="mt-2 text-sm">{c.description || c.name}</p>
        <dl className="about-stats">
          <div><dt>{t(c.member_count === 1 ? "Miembro" : "Miembros")}</dt><dd>{c.member_count}</dd></div>
          <div><dt>{t("Tipo")}</dt><dd>{t(KINDS[c.kind] ?? c.kind)}</dd></div>
          <div><dt>{t("Anónimos")}</dt><dd>{t(c.allow_anonymous ? "Sí" : "No")}</dd></div>
        </dl>
        {!c.archived && <Link href={`/submit?c=${c.slug}`} className="btn btn-red mt-3 w-full">{t("Crear publicación")}</Link>}
      </section>
      <section className="trend-panel" aria-label={t("Reglas")}>
        <h2>{t("Reglas de la comunidad")}</h2>
        <ol className="rules-list">{(c.rules?.length ? c.rules : RULES.map(r => t(r))).map((r, i) => <li key={i}>{r}</li>)}</ol>
        {c.can_manage && <Link href={`/c/${c.slug}/manage`} className="btn btn-white mt-3 w-full">{t("Gestionar comunidad")}</Link>}
      </section>
    </>
  );
}
