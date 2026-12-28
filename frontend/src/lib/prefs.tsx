"use client";
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState } from "react";

export type Theme = "light" | "dark";
export type ThemeChoice = Theme | "auto";
export type ViewMode = "card" | "compact";

const THEME_KEY = "klk_theme", VIEW_KEY = "klk_view";
const DARK = "(prefers-color-scheme: dark)";

/** `theme` es el que se ve; `choice`, lo elegido. Los cambios devuelven false si el navegador no los guardó. */
type Prefs = {
  theme: Theme; choice: ThemeChoice; setTheme: (choice: ThemeChoice) => boolean; toggleTheme: () => void;
  view: ViewMode; setView: (v: ViewMode) => boolean;
};
const Ctx = createContext<Prefs>({ theme: "light", choice: "auto", setTheme: () => false, toggleTheme: () => {}, view: "card", setView: () => false });

function read(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
    return true;
  } catch { return false; }
}
// Automático es no tener nada guardado, como siempre ha sido para quien no elige.
const storedTheme = (): ThemeChoice => { const v = read(THEME_KEY); return v === "light" || v === "dark" ? v : "auto"; };
const storedView = (): ViewMode => (read(VIEW_KEY) === "compact" ? "compact" : "card");

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const [choice, setChoice] = useState<ThemeChoice>("auto");
  const [systemDark, setSystemDark] = useState(false);
  const [view, setViewState] = useState<ViewMode>("card");
  const [loaded, setLoaded] = useState(false);
  const theme: Theme = choice === "auto" ? (systemDark ? "dark" : "light") : choice;

  // Antes de pintar: así los controles nunca muestran un valor que no es.
  useLayoutEffect(() => {
    const system = matchMedia(DARK);
    const load = () => { setChoice(storedTheme()); setViewState(storedView()); };
    const onSystem = () => setSystemDark(system.matches);
    // Otra pestaña cambió algo (sin clave: se vació el almacenamiento).
    const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === THEME_KEY || e.key === VIEW_KEY) load(); };
    load(); onSystem(); setLoaded(true);
    system.addEventListener("change", onSystem);
    window.addEventListener("storage", onStorage);
    return () => { system.removeEventListener("change", onSystem); window.removeEventListener("storage", onStorage); };
  }, []);
  useLayoutEffect(() => {
    if (!loaded) return;
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.prefs = "ready";
  }, [loaded, theme]);

  const setTheme = useCallback((next: ThemeChoice) => { setChoice(next); return write(THEME_KEY, next === "auto" ? null : next); }, []);
  const setView = useCallback((next: ViewMode) => { setViewState(next); return write(VIEW_KEY, next); }, []);
  const toggleTheme = useCallback(() => { setTheme(theme === "dark" ? "light" : "dark"); }, [theme, setTheme]);
  const value = useMemo(() => ({ theme, choice, setTheme, toggleTheme, view, setView }), [theme, choice, setTheme, toggleTheme, view, setView]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const usePrefs = () => useContext(Ctx);

/** Se ejecuta antes de pintar para evitar el parpadeo del tema. Decide igual que PrefsProvider. */
export const THEME_SCRIPT = `var t=null;try{t=localStorage.getItem("klk_theme")}catch(e){}if(t!=="dark"&&t!=="light")t=matchMedia("${DARK}").matches?"dark":"light";document.documentElement.dataset.theme=t`;
