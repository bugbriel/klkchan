"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Feed from "@/components/Feed";

function Results() {
  const q = (useSearchParams().get("q") ?? "").trim();
  return <div><h1 className="mb-3 text-2xl font-bold">Buscar publicaciones</h1>
    {q.length < 2 ? <p role="status">Escribe al menos 2 caracteres en el buscador.</p> : <>
      <p className="mb-5 break-words text-muted">Resultados para «{q}»</p>
      <Feed key={q} search path={`/search/posts?q=${encodeURIComponent(q.slice(0, 100))}`} empty={<p>No encontramos publicaciones para «{q}».</p>} />
    </>}
  </div>;
}
export default function SearchPage() { return <Suspense fallback={<p role="status">Cargando búsqueda…</p>}><Results /></Suspense>; }
