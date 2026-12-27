"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { useState } from "react";
import Feed from "@/components/Feed";
import ForYou from "@/components/ForYou";
import { useAuth } from "@/lib/auth";
import { useCommunitiesVersion } from "@/lib/communities";
import Icon from "@/components/Icon";
import { mediaUrl } from "@/lib/api";

export default function Home() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [scope, setScope] = useState<"all" | "mine" | "you">("all");
  const mine = scope === "mine";
  const version = useCommunitiesVersion();

  return (
    <div>
      <h1 className="mb-5 text-3xl font-bold tracking-tight">{t("Inicio")}</h1>
      {user && (
        <Link href="/submit" className="composer" aria-label={t("Crear publicación")}>
          <span className="composer-avatar overflow-hidden" aria-hidden="true">{user.avatar_url
            ? <img src={mediaUrl(user.avatar_url) ?? ""} alt="" className="h-full w-full object-cover" />
            : user.username[0].toUpperCase()}</span>
          <span className="composer-input">{t("Crear publicación")}</span>
          <Icon name="image" aria-hidden="true" /><Icon name="link" aria-hidden="true" />
        </Link>
      )}
      {user && (
        <div className="mb-4 flex gap-2">
          <button onClick={() => setScope("all")} aria-pressed={scope === "all"} className="scope-button">{t("Todo KLK")}</button>
          <button onClick={() => setScope("you")} aria-pressed={scope === "you"} className="scope-button">{t("Para ti")}</button>
          <button onClick={() => setScope("mine")} aria-pressed={mine} className="scope-button">{t("Mis comunidades")}</button>
        </div>
      )}
      {user && scope === "you" ? <ForYou /> : <Feed
        key={user && mine ? `home-${version}` : "public"}
        path={user && mine ? "/timelines/home" : "/timelines/public"}
        defaultSort={user && mine ? "hot" : "new"}
        empty={
          mine ? (
            <p className="font-bold">
              {t("Aún no sigues ninguna comunidad.")} <Link href="/communities" className="text-red underline">{t("Únete a algunas")}</Link>.
            </p>
          ) : undefined
        }
      />}
    </div>
  );
}
