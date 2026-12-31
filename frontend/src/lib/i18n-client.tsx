"use client";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { setErrorTranslator } from "./api";
import { LANG_KEY, pickLang, TITLES, translate, translateCount, type Lang } from "./i18n";

const Ctx = createContext<{ lang: Lang; setLang: (lang: Lang) => boolean }>({ lang: "es", setLang: () => false });

// Las páginas se generan en español (así siguen siendo estáticas y rápidas); el navegador
// elige el idioma antes de pintar. Ver LANG_SCRIPT en lib/i18n.
export function LangProvider({ children }: { children: React.ReactNode }) {
  const [detected, setDetected] = useState<Lang | null>(null);
  const lang = detected ?? "es";

  useLayoutEffect(() => {
    const load = () => {
      let choice: string | null = null;
      try { choice = localStorage.getItem(LANG_KEY); } catch { /* sin almacenamiento */ }
      setDetected(pickLang(choice, navigator.languages?.join(",")));
    };
    const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === LANG_KEY) load(); }; // otra pestaña
    load();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  useLayoutEffect(() => {
    if (!detected) return;
    document.documentElement.lang = detected;
    document.documentElement.removeAttribute("data-i18n");
  }, [detected]);
  // Next vuelve a escribir el título de la pestaña al cambiar de página.
  useEffect(() => {
    if (!detected) return;
    const other = detected === "en" ? "es" : "en";
    const apply = () => { if (document.title === TITLES[other]) document.title = TITLES[detected]; };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [detected]);

  // Los errores del servidor llegan en español; se traducen antes de mostrarse.
  if (typeof window !== "undefined") setErrorTranslator(message => translate(lang, message));

  const value = useMemo(() => ({
    lang,
    /** Devuelve false si el navegador no lo guardó. */
    setLang: (next: Lang) => {
      setDetected(next);
      try { localStorage.setItem(LANG_KEY, next); return true; } catch { return false; }
    },
  }), [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const { lang, setLang } = useContext(Ctx);
  return useMemo(() => ({
    lang,
    setLang,
    t: (text: string, vars?: Record<string, string | number>) => translate(lang, text, vars),
    /** «1 comentario», «2 comentarios». */
    tn: (n: number, one: string, many: string) => translateCount(lang, n, one, many),
  }), [lang, setLang]);
}
