"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type TrendingCommunity, type TrendingTag } from "@/lib/api";

export default function Trends() {
  const [tags, setTags] = useState<TrendingTag[]>([]);
  const [comms, setComms] = useState<TrendingCommunity[]>([]);

  useEffect(() => {
    api<TrendingTag[]>("/trends/tags?limit=6").then(setTags).catch(() => {});
    api<TrendingCommunity[]>("/trends/communities?limit=5").then(setComms).catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      <section className="sticker rounded-2xl bg-white p-4">
        <h2 className="font-display text-lg">🔥 En tendencia</h2>
        {tags.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Aún no hay etiquetas. Usa #hashtags en tus posts.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {tags.map((t) => (
              <li key={t.name}>
                <Link href={`/tag/${t.name}`} className="flex justify-between font-bold hover:text-red">
                  <span>#{t.name}</span>
                  <span className="text-sm font-semibold text-muted">{t.posts} posts</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="sticker rounded-2xl bg-white p-4">
        <h2 className="font-display text-lg">📈 Comunidades activas</h2>
        {comms.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Sin actividad en las últimas 24 h.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {comms.map((c) => (
              <li key={c.slug}>
                <Link href={`/c/${c.slug}`} className="flex justify-between font-bold hover:text-red">
                  <span>c/{c.slug}</span>
                  <span className="text-sm font-semibold text-muted">{c.posts_24h} hoy</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="px-1 text-xs text-muted">KLKChan · Aquí se habla de todo</p>
    </div>
  );
}
