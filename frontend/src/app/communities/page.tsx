"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type Community } from "@/lib/api";
import Icon from "@/components/Icon";
import { CommunityAvatar } from "@/components/MyCommunities";
import { useAuth } from "@/lib/auth";
import { useCommunitiesVersion } from "@/lib/communities";

const KINDS = [
  { id: "", label: "Todas" },
  { id: "tema", label: "Temas" },
  { id: "provincia", label: "Provincias" },
  { id: "diaspora", label: "Diáspora" },
];

export default function Communities() {
  const { ready, user } = useAuth();
  const { t } = useI18n();
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");
  const [list, setList] = useState<Community[] | null>(null);

  const version = useCommunitiesVersion();

  useEffect(() => {
    if (!ready) return;
    let stale = false;
    const t = setTimeout(() => {
      const p = new URLSearchParams({ limit: "100" });
      if (kind) p.set("kind", kind);
      if (q) p.set("q", q);
      api<Community[]>(`/communities?${p}`).then((r) => { if (!stale) setList(r); }).catch(() => { if (!stale) setList([]); });
    }, 200);
    return () => { stale = true; clearTimeout(t); };
  }, [kind, q, ready, user, version]);

  return (
    <div>
      <h1 className="mb-4 font-display text-2xl">{t("Comunidades")}</h1>
      <input className="field mb-3" placeholder={t("Buscar comunidad…")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("Buscar comunidad")} />
      <div className="mb-4 flex flex-wrap gap-2">
        {KINDS.map((k) => (
          <button key={k.id} type="button" onClick={() => setKind(k.id)} aria-pressed={kind === k.id} className="chip">{t(k.label)}</button>
        ))}
        {user && <Link href="/communities/new" className="btn btn-red ml-auto">{t("+ Crear")}</Link>}
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {list?.map((c) => (
          <li key={c.id}>
            <Link href={`/c/${c.slug}`} className="community-card">
              <CommunityAvatar slug={c.slug} size={40} />
              <span className="min-w-0">
                <span className="block font-extrabold">c/{c.slug}</span>
                <span className="line-clamp-2 text-sm text-muted">{c.description || c.name}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 text-xs font-bold text-muted">
                  {c.member_count} {t(c.member_count === 1 ? "miembro" : "miembros")}
                  {c.is_member && <span className="member-tag"><Icon name="check" width={12} height={12} />{t("Eres miembro")}</span>}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {list?.length === 0 && <p className="font-bold">{t("No encontramos comunidades con eso.")}</p>}
    </div>
  );
}
