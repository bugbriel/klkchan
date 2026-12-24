"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type TrendingCommunity, type TrendingTag } from "@/lib/api";

export default function Trends() {
  const { t, tn } = useI18n();
  const [tags, setTags] = useState<TrendingTag[]>([]);
  const [comms, setComms] = useState<TrendingCommunity[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    api<TrendingTag[]>("/trends/tags?limit=6", { signal: controller.signal }).then(setTags).catch(() => {});
    api<TrendingCommunity[]>("/trends/communities?limit=5", { signal: controller.signal }).then(setComms).catch(() => {});
    return () => controller.abort();
  }, []);
  return <div className="space-y-4">
    {tags.length > 0 && <section className="trend-panel">
      <h2>{t("En tendencia")}</h2><p className="trend-period">{t("Últimos 7 días")}</p>
      <ul>{tags.map(tag => <li key={tag.name}><Link href={`/tag/${tag.name}`}><strong>#{tag.name}</strong><span>{tn(tag.posts, "publicación", "publicaciones")}</span></Link></li>)}</ul>
    </section>}
    {comms.length > 0 && <section className="trend-panel">
      <h2>{t("Comunidades activas")}</h2><p className="trend-period">{t("Actividad en las últimas 24 h")}</p>
      <ul>{comms.map(c => <li key={c.slug}><Link href={`/c/${c.slug}`}><strong>{c.name}</strong><span>{tn(c.posts_24h, "publicación", "publicaciones")} · c/{c.slug}</span></Link></li>)}</ul>
    </section>}
  </div>;
}
