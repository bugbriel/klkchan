"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type Community } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useCommunitiesVersion } from "@/lib/communities";

export function communityColor(slug: string) {
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h} 55% 31%)`; // con texto blanco se lee en cualquier tono
}

export function CommunityAvatar({ slug, size = 24 }: { slug: string; size?: number }) {
  return <span className="c-avatar" style={{ background: communityColor(slug), width: size, height: size, fontSize: size * 0.5 }} aria-hidden="true">{slug[0]?.toUpperCase()}</span>;
}

export default function MyCommunities() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [list, setList] = useState<Community[]>([]);
  const version = useCommunitiesVersion();
  useEffect(() => {
    if (!user) { setList([]); return; }
    const controller = new AbortController();
    api<Community[]>("/communities?mine=true&limit=30", { signal: controller.signal }).then((r) => { if (!controller.signal.aborted) setList(r); }).catch(() => {});
    return () => controller.abort();
  }, [user, version]);
  return (
    <section className="mt-5" aria-label={t("Mis comunidades")}>
      <h2 className="side-heading">{t("Mis comunidades")}</h2>
      {list.length === 0 ? (
        <p className="px-3 text-xs text-muted">{t("Únete a comunidades para verlas aquí.")}</p>
      ) : (
        <ul className="space-y-0.5">
          {list.map((c) => (
            <li key={c.id}><Link href={`/c/${c.slug}`} className="nav-item !py-1.5"><CommunityAvatar slug={c.slug} /><span className="truncate">c/{c.slug}</span></Link></li>
          ))}
        </ul>
      )}
    </section>
  );
}
