import { useEffect, useState } from "react";
import { api, API_ORIGIN } from "./api";

export type Provider = "google" | "facebook";
export const PROVIDER_NAMES: Record<Provider, string> = { google: "Google", facebook: "Facebook" };

/** Los proveedores que el servidor tiene configurados. Sin claves, ninguno. */
export function useProviders(): Provider[] {
  const [list, setList] = useState<Provider[]>([]);
  useEffect(() => {
    api<Record<Provider, boolean>>("/auth/providers")
      .then(r => setList((Object.keys(PROVIDER_NAMES) as Provider[]).filter(name => r[name] === true)))
      .catch(() => {}); // sin ellos queda el formulario de siempre
  }, []);
  return list;
}

/** Es una navegación completa: el proveedor devuelve a la persona al API. */
export function startUrl(provider: Provider, params: Record<string, string> = {}): string {
  const query = new URLSearchParams(params).toString();
  return `${API_ORIGIN}/api/v1/auth/oauth/${provider}/start${query ? `?${query}` : ""}`;
}
