"use client";
import { useI18n } from "@/lib/i18n-client";
import type { Policy } from "@/lib/policies";

export default function PolicyPage({ policy }: { policy: Policy }) {
  const { t, lang } = useI18n();
  const date = new Intl.DateTimeFormat(lang === "en" ? "en-US" : "es-DO", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${policy.updated}T00:00:00Z`));
  return <article className="policy-page panel">
    <p className="policy-eyebrow">{t("Acerca de KLKCHAN")}</p>
    <h1>{policy.title}</h1>
    <p className="policy-meta">{t("Versión")} {policy.version} · {t("Actualizado el")} <time dateTime={policy.updated}>{date}</time></p>
    <p className="policy-draft"><strong>{t("Borrador pendiente de aprobación.")}</strong> {t("Este contenido es preliminar y no constituye un documento jurídicamente aprobado.")}</p>
    {lang === "en" && <p className="policy-meta">{t("Este documento solo está disponible en español.")}</p>}
    <nav className="policy-index" aria-label={t("Índice de contenido")}>
      <h2>{t("En este documento")}</h2>
      <ol>{policy.sections.map(section => <li key={section.id}><a href={`#${section.id}`}>{section.title}</a></li>)}</ol>
    </nav>
    {policy.sections.map(section => <section className="policy-section" id={section.id} key={section.id}>
      <h2>{section.title}</h2><p>{section.text}</p>
    </section>)}
  </article>;
}
