"use client";
import { plural } from "@/lib/plural";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type TrendingCommunity, type TrendingTag } from "@/lib/api";

export default function Trends() {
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
      <h2>En tendencia</h2><p className="trend-period">Últimos 7 días</p>
      <ul>{tags.map(t => <li key={t.name}><Link href={`/tag/${t.name}`}><strong>#{t.name}</strong><span>{plural(t.posts, "publicación", "publicaciones")}</span></Link></li>)}</ul>
    </section>}
    {comms.length > 0 && <section className="trend-panel">
      <h2>Comunidades activas</h2><p className="trend-period">Actividad en las últimas 24 h</p>
      <ul>{comms.map(c => <li key={c.slug}><Link href={`/c/${c.slug}`}><strong>{c.name}</strong><span>{plural(c.posts_24h, "publicación", "publicaciones")} · c/{c.slug}</span></Link></li>)}</ul>
    </section>}
  </div>;
}
