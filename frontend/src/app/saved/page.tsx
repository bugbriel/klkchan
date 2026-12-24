"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import Feed from "@/components/Feed";
import { useAuth } from "@/lib/auth";

export default function Saved() {
  const { user, ready } = useAuth();
  const { t } = useI18n();
  if (ready && !user) return <p className="font-bold"><Link href="/login" className="text-red underline">{t("Inicia sesión")}</Link> {t("para ver tus publicaciones guardadas.")}</p>;
  return (
    <div>
      <h1 className="mb-5 text-3xl font-bold tracking-tight">{t("Guardados")}</h1>
      {ready && user && <Feed path="/posts/saved/mine" search empty={<p className="font-bold">{t("Todavía no has guardado nada. Usa «Guardar» en cualquier publicación.")}</p>} />}
    </div>
  );
}
