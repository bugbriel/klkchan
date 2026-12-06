"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, ApiError, getToken, setToken, endSession, type User } from "./api";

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

  const refresh = useCallback(async () => {
    if (!getToken()) { setUser(null); setReady(true); return; }
    try { setUser(await api<User>("/users/me")); }
    catch (e) { if (e instanceof ApiError && e.status === 401) { setToken(null); setUser(null); } }
    setReady(true);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    const clear = () => setUser(null);
    window.addEventListener("klk:logout", clear);
    return () => window.removeEventListener("klk:logout", clear);
  }, []);

  const login = async (username: string, password: string) => {
    const t = await api<{ access_token: string }>("/auth/token", { method: "POST", form: { username, password } });
    setToken(t.access_token);
    await refresh();
  };
  const logout = async () => {
    const confirmed = await endSession();
    setUser(null);
    if (!confirmed) window.alert("Sesión cerrada solo en este navegador. No se pudo confirmar la revocación en el servidor; vuelve a intentarlo cuando tengas conexión.");
    window.location.assign("/login");
  };

  return <AuthCtx.Provider value={{ user, ready, login, logout, refresh }}>{children}</AuthCtx.Provider>;
}
