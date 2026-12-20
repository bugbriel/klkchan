"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type Theme = "light" | "dark";
export type ViewMode = "card" | "compact";

type Prefs = { theme: Theme; toggleTheme: () => void; view: ViewMode; setView: (v: ViewMode) => void };
const Ctx = createContext<Prefs>({ theme: "light", toggleTheme: () => {}, view: "card", setView: () => {} });

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>("light");
  const [view, setViewState] = useState<ViewMode>("card");
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
    try { if (localStorage.getItem("klk_view") === "compact") setViewState("compact"); } catch { /* sin almacenamiento */ }
  }, []);
  const toggleTheme = useCallback(() => {
    setTheme((t) => {
      const next: Theme = t === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("klk_theme", next); } catch { /* sin almacenamiento */ }
      return next;
    });
  }, []);
  const setView = useCallback((v: ViewMode) => {
    setViewState(v);
    try { localStorage.setItem("klk_view", v); } catch { /* sin almacenamiento */ }
  }, []);
  return <Ctx.Provider value={{ theme, toggleTheme, view, setView }}>{children}</Ctx.Provider>;
}

export const usePrefs = () => useContext(Ctx);

/** Se ejecuta antes de pintar para evitar el parpadeo del tema. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("klk_theme");if(!t)t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}`;
