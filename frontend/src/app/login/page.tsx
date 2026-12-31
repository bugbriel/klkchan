"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authDestination } from "@/lib/auth-return";
import { useAuth } from "@/lib/auth";
import PasswordInput from "@/components/PasswordInput";
import AuthCard from "@/components/AuthCard";
import SocialButtons from "@/components/SocialButtons";

// Motivos con los que se vuelve de Google o Facebook. Nunca se muestra texto de la dirección.
const PROVIDER_ERRORS: Record<string, string> = {
  state: "El intento de entrada caducó. Vuelve a probar.",
  cancelled: "Cancelaste la entrada.",
  provider: "No pudimos completar la entrada con ese servicio. Inténtalo de nuevo.",
  exists: "Ya hay una cuenta con ese correo. Entra con tu contraseña y conecta Google o Facebook desde Ajustes.",
  suspended: "Tu cuenta está suspendida",
};

export default function Login() {
  const { login } = useAuth();
  const router = useRouter();
  const { t } = useI18n();
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [next, setNext] = useState("");
  const [providerError, setProviderError] = useState("");
  useEffect(() => {
    setHydrated(true);
    setNext(authDestination(""));
    setProviderError(PROVIDER_ERRORS[new URLSearchParams(window.location.search).get("error") ?? ""] ?? "");
  }, []);
  const registerHref = next ? `/register?next=${next}` : "/register";

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setProviderError(""); setBusy(true);
    try { await login(u, p); router.push(authDestination("/")); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  return (
    <AuthCard title={t("Entrar a KLK")}>
      {providerError && <p className="auth-notice" role="alert">{t(providerError)}</p>}
      <SocialButtons next={next} divider={t("o con tu usuario")} />
      <form onSubmit={submit} className="space-y-3">
        <label className="block font-bold">{t("Usuario o correo")}
          <input className="field mt-1 font-normal" required disabled={!hydrated} autoComplete="username" value={u} onChange={(e) => setU(e.target.value)} />
        </label>
        <div><label className="block font-bold" htmlFor="login-password">{t("Contraseña")}</label>
          <PasswordInput id="login-password" className="field mt-1 font-normal" required disabled={!hydrated} autoComplete="current-password" value={p} onChange={(e) => setP(e.target.value)} />
        </div>
        {err && <p className="font-bold text-red" role="alert">{err}</p>}
        <button className="btn btn-red w-full" disabled={busy || !hydrated}>{t("Entrar")}</button>
        <Link href="/forgot-password" className="w-fit py-1.5 block text-sm font-bold underline">{t("Olvidé mi contraseña")}</Link>
      </form>
      <p className="text-sm">{t("¿No tienes cuenta?")} <Link href={registerHref} className="font-bold text-red underline">{t("Crea una")}</Link></p>
    </AuthCard>
  );
}
