"use client";
import { useI18n } from "@/lib/i18n-client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, ApiError, clearSession, getToken, setToken, endSession, handleLogoutSignal, LOGOUT_SIGNAL_KEY, sessionEpoch, type User } from "./api";

type Ctx = {
  user: User | null;
  ready: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};
const AuthCtx = createContext<Ctx>(null!);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const revision = useRef(0);
  const current = useRef<User | null>(null);
  current.current = user;

  const refresh = useCallback(async () => {
    if (!getToken()) { setUser(null); setReady(true); return; }
    const started = revision.current;
    try {
      const me = await api<User>("/users/me");
      // Si nada cambió se conserva el mismo objeto: así no se recarga lo que se está leyendo.
      if (started === revision.current) setUser(prev => prev && JSON.stringify(prev) === JSON.stringify(me) ? prev : me);
    }
    catch (e) { if (started === revision.current && e instanceof ApiError && e.status === 401) { setToken(null); setUser(null); } }
    if (started === revision.current) setReady(true);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    const clear = () => { revision.current++; setUser(null); setReady(true); };
    const onStorage = (event: StorageEvent) => {
      if (event.key === LOGOUT_SIGNAL_KEY) handleLogoutSignal(event.newValue);
      if (event.key !== "klk_token") return;
      if (event.newValue === null && !getToken()) clearSession();
      else if (event.newValue && !current.current) refresh(); // se inició sesión en otra ventana
    };
    // Al volver a una ventana se comprueba la sesión: pudo cerrarse aquí o en otro equipo.
    let checked = 0;
    const onReturn = () => {
      if (document.visibilityState !== "visible") return;
      if (current.current && !getToken()) clearSession();
      else if (getToken() && Date.now() - checked > 10_000) { checked = Date.now(); refresh(); }
    };
    window.addEventListener("klk:logout", clear);
    window.addEventListener("storage", onStorage);
    const returns = ["focus", "pageshow"];
    returns.forEach(name => window.addEventListener(name, onReturn));
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      window.removeEventListener("klk:logout", clear); window.removeEventListener("storage", onStorage);
      returns.forEach(name => window.removeEventListener(name, onReturn));
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [refresh]);

  const login = async (username: string, password: string) => {
    const t = await api<{ access_token: string }>("/auth/token", { method: "POST", form: { username, password } });
    revision.current++;
    setToken(t.access_token);
    await refresh();
  };
  const logout = async () => {
    const epoch = sessionEpoch();
    revision.current++;
    const confirmed = await endSession();
    if (epoch !== sessionEpoch()) return;
    if (!confirmed) window.alert(t("Sesión cerrada solo en este navegador. No se pudo confirmar la revocación en el servidor; vuelve a intentarlo cuando tengas conexión."));
    window.location.assign("/login");
  };

  return <AuthCtx.Provider value={{ user, ready, login, logout, refresh }}>{children}</AuthCtx.Provider>;
}
