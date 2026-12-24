"use client";
import { useI18n } from "@/lib/i18n-client";
type SponsoredCardProps = {
  company: string;
  title: string;
  image: string;
  imageAlt: string;
  destination?: string;
  example?: boolean;
  onVisit?: () => void;
};

export default function SponsoredCard({ company, title, image, imageAlt, destination, example = false, onVisit }: SponsoredCardProps) {
  const { t } = useI18n();
  const safeDestination = destination && /^https?:\/\//i.test(destination) ? destination : undefined;
  return <article className="sticker overflow-hidden rounded-2xl bg-white" aria-label={t("Anuncio de {company}", { company })}>
    <div className="space-y-2 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-extrabold">{company}</span>
        <span className="rounded-full bg-sun px-2 py-0.5 font-bold">{t("Patrocinado")}</span>
        {example && <span className="text-muted">{t("Ejemplo · empresa ficticia")}</span>}
      </div>
      <h3 className="text-xl font-extrabold leading-snug">{title}</h3>
    </div>
    {/* Local or caller-provided image; follows the existing PostCard convention. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={image} alt={imageAlt} width={800} height={480} className="aspect-[5/3] w-full border-y-2 border-ink object-cover" />
    <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
      <p className="text-sm text-muted">{example ? t("Vista previa. Este anuncio no está publicado.") : company}</p>
      {!example && safeDestination ? <a className="btn btn-sun" href={safeDestination} onClick={onVisit} target="_blank" rel="sponsored noopener noreferrer">{t("Visitar sitio")}<span className="sr-only"> {t("(abre otra pestaña)")}</span></a>
        : <button className="btn btn-sun" disabled title={t("Disponible cuando el anuncio tenga un destino real")}>{t("Visitar sitio")}</button>}
    </div>
  </article>;
}
