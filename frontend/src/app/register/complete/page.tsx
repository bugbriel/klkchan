"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import AuthCard from "@/components/AuthCard";
import { api, setToken } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n-client";
import { PROVIDER_NAMES, type Provider } from "@/lib/oauth";

type Pending = { provider: Provider; email: string; email_locked: boolean; next: string };

/** Último paso al registrarse con Google o Facebook: elegir el nombre público. */
export default function CompleteSignup() {
  const { t } = useI18n();
  const { refresh } = useAuth();
  const router = useRouter();
  const [pending, setPending] = useState<Pending | null>(null);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<Pending>("/auth/oauth/pending").then(data => { setPending(data); setEmail(data.email); }).catch(e => setError((e as Error).message));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      const result = await api<{ access_token: string }>("/auth/oauth/complete", { method: "POST", json: { username, email: email || null } });
      setToken(result.access_token);
      await refresh();
      router.push(pending?.next || "/communities");
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  return (
    <AuthCard title={t("Elige tu nombre de usuario")}>
      {pending ? <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-muted">{t("Entraste con {name}. Solo falta el nombre con el que te verán; no uses tu correo ni tu nombre real si no quieres.", { name: PROVIDER_NAMES[pending.provider] })}</p>
        <label className="block font-bold">{t("Usuario")}
          <input className="field mt-1 font-normal" required autoFocus pattern="[a-zA-Z0-9_]{3,24}" autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} />
          <span className="text-xs font-normal text-muted">{t("3–24 letras, números o _")}</span>
        </label>
        <label className="block font-bold">{t("Correo")}
          <input className="field mt-1 font-normal" type="email" required readOnly={pending.email_locked} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        {error && <p className="font-bold text-red" role="alert">{t(error)}</p>}
        <button className="btn btn-red w-full" disabled={busy}>{t("Crear cuenta")}</button>
      </form> : error ? <>
        <p className="font-bold text-red" role="alert">{t(error)}</p>
        <Link href="/register" className="btn btn-white">{t("Volver a empezar")}</Link>
      </> : <p role="status">{t("Cargando…")}</p>}
    </AuthCard>
  );
}
