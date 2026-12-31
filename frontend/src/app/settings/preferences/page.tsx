"use client";
import { useState } from "react";
import { useI18n } from "@/lib/i18n-client";
import { usePrefs, type ThemeChoice, type ViewMode } from "@/lib/prefs";
import type { Lang } from "@/lib/i18n";

type Option<T extends string> = { value: T; label: string; lang?: Lang };

function Choice<T extends string>({ name, title, hint, options, value, onChange }: {
  name: string; title: string; hint?: string; options: Option<T>[]; value: T; onChange: (value: T) => boolean;
}) {
  const { t } = useI18n();
  const [saved, setSaved] = useState<boolean | null>(null);
  return (
    <fieldset className="panel settings-choice">
      <legend className="sr-only">{title}</legend>
      <h2 className="text-lg font-bold" aria-hidden="true">{title}</h2>
      {hint && <p className="text-sm text-muted">{hint}</p>}
      <div className="settings-options">
        {options.map(o => (
          <label key={o.value} lang={o.lang}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => setSaved(onChange(o.value))} />{o.label}
          </label>
        ))}
      </div>
      <p role="status" className="settings-status">{saved && t("Cambio guardado.")}</p>
      {saved === false && <p role="alert" className="text-sm font-bold text-red">{t("El cambio se ve ahora, pero este navegador no permitió guardarlo.")}</p>}
    </fieldset>
  );
}

export default function PreferenceSettings() {
  const { t, lang, setLang } = useI18n();
  const { choice, setTheme, view, setView } = usePrefs();
  return (
    <>
      <p className="text-sm text-muted">{t("Se guardan en este navegador, no en tu cuenta.")}</p>
      <Choice<Lang> name="language" title={t("Idioma")} value={lang} onChange={setLang}
        options={[{ value: "es", label: "Español", lang: "es" }, { value: "en", label: "English", lang: "en" }]} />
      <Choice<ThemeChoice> name="theme" title={t("Tema")} hint={t("Automático usa el tema de tu dispositivo.")} value={choice} onChange={setTheme}
        options={[{ value: "light", label: t("Claro") }, { value: "dark", label: t("Oscuro") }, { value: "auto", label: t("Automático") }]} />
      <Choice<ViewMode> name="view" title={t("Vista del feed")} value={view} onChange={setView}
        options={[{ value: "card", label: t("Tarjetas") }, { value: "compact", label: t("Compacta") }]} />
    </>
  );
}
