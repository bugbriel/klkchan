"use client";
import { useI18n } from "@/lib/i18n-client";
import { useState, type ReactNode, type SyntheticEvent } from "react";

/** Trozo de texto oculto hasta que se toca. */
export default function Spoiler({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [shown, setShown] = useState(false);
  if (shown) return <span className="spoiler">{children}</span>;
  const reveal = (event: SyntheticEvent) => { event.preventDefault(); event.stopPropagation(); setShown(true); };
  return (
    <span className="spoiler spoiler-hidden" role="button" tabIndex={0} aria-label={t("Spoiler: pulsa para verlo")} title={t("Pulsa para ver")}
      onClick={reveal} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") reveal(event); }}>
      <span aria-hidden="true">{children}</span>
    </span>
  );
}
