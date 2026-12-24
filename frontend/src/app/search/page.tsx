"use client";
import { useI18n } from "@/lib/i18n-client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Feed from "@/components/Feed";

function Results() {
  const q = (useSearchParams().get("q") ?? "").trim();
  const { t } = useI18n();
  return <div><h1 className="mb-3 text-2xl font-bold">{t("Buscar publicaciones")}</h1>
    {q.length < 2 ? <p role="status">{t("Escribe al menos 2 caracteres en el buscador.")}</p> : <>
      <p className="mb-5 break-words text-muted">{t("Resultados para «{q}»", { q })}</p>
      <Feed key={q} search path={`/search/posts?q=${encodeURIComponent(q.slice(0, 100))}`} empty={<p>{t("No encontramos publicaciones para «{q}».", { q })}</p>} />
    </>}
  </div>;
}
function Loading() { const { t } = useI18n(); return <p role="status">{t("Cargando búsqueda…")}</p>; }
export default function SearchPage() { return <Suspense fallback={<Loading />}><Results /></Suspense>; }
