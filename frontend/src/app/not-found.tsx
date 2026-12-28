"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";

export default function NotFound() {
  const { t } = useI18n();
  return (
    <div className="panel text-center">
      <h1 className="text-2xl font-extrabold">{t("Esa página no existe")}</h1>
      <p className="mt-2 text-muted">{t("Puede que el enlace esté mal escrito o que la página ya no esté.")}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Link href="/" className="btn btn-red">{t("Volver al inicio")}</Link>
        <Link href="/communities" className="btn btn-white">{t("Explorar comunidades")}</Link>
      </div>
    </div>
  );
}
