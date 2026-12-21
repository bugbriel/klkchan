import type { Policy } from "@/lib/policies";

export default function PolicyPage({ policy }: { policy: Policy }) {
  const date = new Intl.DateTimeFormat("es-DO", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${policy.updated}T00:00:00Z`));
  return <article className="policy-page panel">
    <p className="policy-eyebrow">Acerca de KLKCHAN</p>
    <h1>{policy.title}</h1>
    <p className="policy-meta">Versión {policy.version} · Actualizado el <time dateTime={policy.updated}>{date}</time></p>
    <p className="policy-draft"><strong>Borrador pendiente de aprobación.</strong> Este contenido es preliminar y no constituye un documento jurídicamente aprobado.</p>
    <nav className="policy-index" aria-label="Índice de contenido">
      <h2>En este documento</h2>
      <ol>{policy.sections.map(section => <li key={section.id}><a href={`#${section.id}`}>{section.title}</a></li>)}</ol>
    </nav>
    {policy.sections.map(section => <section className="policy-section" id={section.id} key={section.id}>
      <h2>{section.title}</h2><p>{section.text}</p>
    </section>)}
  </article>;
}
