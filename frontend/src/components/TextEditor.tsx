"use client";
import dynamic from "next/dynamic";
import { useI18n } from "@/lib/i18n-client";

function Loading() {
  const { t } = useI18n();
  return <div className="field min-h-24 text-muted" aria-busy="true">{t("Cargando editor…")}</div>;
}

// El editor pesa bastante: se descarga solo cuando hay un cuadro donde escribir.
export default dynamic(() => import("./RichTextEditor"), { ssr: false, loading: () => <Loading /> });
