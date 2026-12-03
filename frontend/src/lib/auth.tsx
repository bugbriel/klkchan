"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, hasSession, saveTokens, type Tokens, type User } from "./api";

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
    if (!hasSession()) { setUser(null); setReady(true); return; }
    try { setUser(await api<User>("/users/me")); }
    catch { setUser(null); }
    setReady(true);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const login = async (username: string, password: string) => {
    saveTokens(await api<Tokens>("/auth/token", { method: "POST", form: { username, password } }));
    await refresh();
  };
  const logout = async () => {
    // Aunque el servidor no responda, la sesión se borra de este navegador.
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    saveTokens(null);
    setUser(null);
  };

  return <AuthCtx.Provider value={{ user, ready, login, logout, refresh }}>{children}</AuthCtx.Provider>;
}
