"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authDestination } from "@/lib/auth-return";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import PasswordInput from "@/components/PasswordInput";
import AuthCard from "@/components/AuthCard";
import SocialButtons from "@/components/SocialButtons";

export default function Register() {
  const { login } = useAuth();
  const router = useRouter();
  const { t } = useI18n();
  const [f, setF] = useState({ username: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [next, setNext] = useState("");
  useEffect(() => { setNext(authDestination("")); }, []);
  const loginHref = next ? `/login?next=${next}` : "/login";

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      await api("/auth/register", { method: "POST", json: f });
      await login(f.username, f.password);
      router.push(authDestination("/communities"));
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  return (
    <AuthCard title={t("Únete a KLKChan")}>
      <SocialButtons next={next} divider={t("o con tu correo")} />
      <form onSubmit={submit} className="space-y-3">
        <label className="block font-bold">{t("Usuario")}
          <input className="field mt-1 font-normal" required pattern="[a-zA-Z0-9_]{3,24}" autoComplete="username" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />
          <span className="text-xs font-normal text-muted">{t("3–24 letras, números o _")}</span>
        </label>
        <label className="block font-bold">{t("Correo")}
          <input className="field mt-1 font-normal" type="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </label>
        <div><label className="block font-bold" htmlFor="register-password">{t("Contraseña")}</label>
          <PasswordInput id="register-password" className="field mt-1 font-normal" required minLength={8} autoComplete="new-password" aria-describedby="register-password-hint" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          <span id="register-password-hint" className="text-xs font-normal text-muted">{t("Mínimo 8 caracteres")}</span>
        </div>
        {err && <p className="font-bold text-red" role="alert">{err}</p>}
        <button className="btn btn-red w-full" disabled={busy}>{t("Crear cuenta")}</button>
      </form>
      <p className="text-sm">{t("¿Ya tienes cuenta?")} <Link href={loginHref} className="font-bold text-red underline">{t("Entra")}</Link></p>
    </AuthCard>
  );
}
