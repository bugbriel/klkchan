"use client";
import { useI18n } from "@/lib/i18n-client";

export default function TranslationToggle({ state }: { state: { available: boolean; original: boolean; toggle: () => void } }) {
  const { t } = useI18n();
  if (!state.available) return null;
  return <button type="button" className="translation-toggle" onClick={state.toggle}>{t(state.original ? "Ver traducción" : "Traducido · Ver original")}</button>;
}
