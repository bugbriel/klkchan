"use client";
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
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const revision = useRef(0);

  const refresh = useCallback(async () => {
    if (!getToken()) { setUser(null); setReady(true); return; }
    const started = revision.current;
    try { const current = await api<User>("/users/me"); if (started === revision.current) setUser(current); }
    catch (e) { if (started === revision.current && e instanceof ApiError && e.status === 401) { setToken(null); setUser(null); } }
    if (started === revision.current) setReady(true);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    const clear = () => { revision.current++; setUser(null); setReady(true); };
    const onStorage = (event: StorageEvent) => {
      if (event.key === LOGOUT_SIGNAL_KEY) handleLogoutSignal(event.newValue);
      if (event.key === "klk_token" && event.newValue === null && !getToken()) clearSession();
    };
    window.addEventListener("klk:logout", clear);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener("klk:logout", clear); window.removeEventListener("storage", onStorage); };
  }, []);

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
    if (!confirmed) window.alert("Sesión cerrada solo en este navegador. No se pudo confirmar la revocación en el servidor; vuelve a intentarlo cuando tengas conexión.");
    window.location.assign("/login");
  };

  return <AuthCtx.Provider value={{ user, ready, login, logout, refresh }}>{children}</AuthCtx.Provider>;
}
