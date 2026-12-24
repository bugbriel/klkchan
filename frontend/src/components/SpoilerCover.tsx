"use client";
import { useI18n } from "@/lib/i18n-client";
import { useState, type ReactNode } from "react";

/** Difumina el texto y la imagen de una publicación marcada como spoiler. */
export default function SpoilerCover({ active, children }: { active: boolean; children: ReactNode }) {
  const { t } = useI18n();
  const [shown, setShown] = useState(false);
  if (!active || shown) return <>{children}</>;
  return (
    <div className="spoiler-cover">
      <div className="spoiler-blur" inert aria-hidden="true">{children}</div>
      <button type="button" className="spoiler-reveal" onClick={() => setShown(true)}><span>{t("Ver spoiler")}</span></button>
    </div>
  );
}
