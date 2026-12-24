"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  return (
    <div className="panel text-center" role="alert">
      <h1 className="text-2xl font-extrabold">{t("Algo salió mal")}</h1>
      <p className="mt-2 text-muted">{t("No pudimos mostrar esta página.")}</p>
      <div className="mt-4 flex justify-center gap-2">
        <button onClick={reset} className="btn btn-red">{t("Reintentar")}</button>
        <Link href="/" className="btn btn-white">{t("Volver al inicio")}</Link>
      </div>
    </div>
  );
}
