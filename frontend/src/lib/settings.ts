import { useRef } from "react";
import type { User } from "./api";
import { useAuth } from "./auth";

export const SETTINGS_TABS = [
  { href: "/settings/account", label: "Cuenta" },
  { href: "/settings/profile", label: "Perfil" },
  { href: "/settings/preferences", label: "Preferencias" },
] as const;

/** La cuenta abierta. Si la sesión se cierra con la página abierta, sigue la última: así no se pierde lo escrito. */
export function useAccount(): User | null {
  const { user } = useAuth();
  const last = useRef<User | null>(null);
  if (user) last.current = user;
  return last.current;
}
