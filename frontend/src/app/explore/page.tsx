"use client";
import { useI18n } from "@/lib/i18n-client";
import Feed from "@/components/Feed";

export default function Explore() {
  const { t } = useI18n();
  return (
    <div>
      <h1 className="mb-1 font-display text-2xl">{t("Explorar")}</h1>
      <p className="mb-4 font-semibold text-muted">{t("Lo que más se está hablando ahora en KLK.")}</p>
      <Feed path="/timelines/public" defaultSort="hot" />
    </div>
  );
}
