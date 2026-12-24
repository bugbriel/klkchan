"use client";
import { useI18n } from "@/lib/i18n-client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Icon from "./Icon";

export default function SearchBox() {
  const router = useRouter();
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  return <form role="search" className="site-search" onSubmit={e => { e.preventDefault(); router.push(`/search?q=${encodeURIComponent(query.trim())}`); }}>
    <label htmlFor="site-search" className="sr-only">{t("Buscar publicaciones")}</label>
    <input id="site-search" type="search" value={query} maxLength={100} onChange={e => setQuery(e.target.value)} placeholder={t("Buscar en KLKchan")} />
    <button aria-label={t("Buscar")} type="submit"><Icon name="search" /></button>
  </form>;
}
