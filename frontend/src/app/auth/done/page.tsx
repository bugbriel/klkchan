"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { api, setToken } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { authDestination } from "@/lib/auth-return";
import { useI18n } from "@/lib/i18n-client";

/** De vuelta de Google o Facebook: la cookie ya está puesta y aquí se pide el acceso. */
export default function SignedIn() {
  const { t } = useI18n();
  const { refresh } = useAuth();
  const router = useRouter();
  useEffect(() => {
    api<{ access_token: string }>("/auth/refresh", { method: "POST" })
      .then(async result => { setToken(result.access_token); await refresh(); router.replace(authDestination("/")); })
      .catch(() => router.replace("/login?error=provider"));
  }, [refresh, router]);
  return <p role="status" className="panel text-center font-bold">{t("Entrando…")}</p>;
}
