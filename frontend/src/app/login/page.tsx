"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authDestination } from "@/lib/auth-return";
import { useAuth } from "@/lib/auth";
import PasswordInput from "@/components/PasswordInput";

export default function Login() {
  const { login } = useAuth();
  const router = useRouter();
  const { t } = useI18n();
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [registerHref, setRegisterHref] = useState("/register");
  useEffect(() => { setHydrated(true); const next = authDestination(""); if (next) setRegisterHref(`/register?next=${next}`); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    try { await login(u, p); router.push(authDestination("/")); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="sticker mx-auto max-w-md space-y-3 rounded-2xl bg-white p-6">
      <h1 className="font-display text-2xl">{t("Entrar a KLK")}</h1>
      <label className="block font-bold">{t("Usuario o correo")}
        <input className="field mt-1 font-normal" required disabled={!hydrated} autoComplete="username" value={u} onChange={(e) => setU(e.target.value)} />
      </label>
      <div><label className="block font-bold" htmlFor="login-password">{t("Contraseña")}</label>
        <PasswordInput id="login-password" className="field mt-1 font-normal" required disabled={!hydrated} autoComplete="current-password" value={p} onChange={(e) => setP(e.target.value)} />
      </div>
      {err && <p className="font-bold text-red" role="alert">{err}</p>}
      <button className="btn btn-red w-full" disabled={busy || !hydrated}>{t("Entrar")}</button>
      <Link href="/forgot-password" className="w-fit py-1.5 block text-sm font-bold underline">{t("Olvidé mi contraseña")}</Link>
      <p className="text-sm">{t("¿No tienes cuenta?")} <Link href={registerHref} className="font-bold text-red underline">{t("Crea una")}</Link></p>
    </form>
  );
}
