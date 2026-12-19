"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authDestination } from "@/lib/auth-return";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import PasswordInput from "@/components/PasswordInput";

export default function Register() {
  const { login } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({ username: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [loginHref, setLoginHref] = useState("/login");
  useEffect(() => { if (authDestination("/") === "/ads") setLoginHref("/login?next=/ads"); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      await api("/auth/register", { method: "POST", json: f });
      await login(f.username, f.password);
      router.push(authDestination("/communities"));
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="sticker mx-auto max-w-md space-y-3 rounded-2xl bg-white p-6">
      <h1 className="font-display text-2xl">Únete a KLKChan</h1>
      <label className="block font-bold">Usuario
        <input className="field mt-1 font-normal" required pattern="[a-zA-Z0-9_]{3,24}" autoComplete="username" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />
        <span className="text-xs font-normal text-muted">3–24 letras, números o _</span>
      </label>
      <label className="block font-bold">Correo
        <input className="field mt-1 font-normal" type="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      </label>
      <div><label className="block font-bold" htmlFor="register-password">Contraseña</label>
        <PasswordInput id="register-password" className="field mt-1 font-normal" required minLength={8} autoComplete="new-password" aria-describedby="register-password-hint" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <span id="register-password-hint" className="text-xs font-normal text-muted">Mínimo 8 caracteres</span>
      </div>
      {err && <p className="font-bold text-red" role="alert">{err}</p>}
      <button className="btn btn-red w-full" disabled={busy}>Crear cuenta</button>
      <p className="text-sm">¿Ya tienes cuenta? <Link href={loginHref} className="font-bold text-red underline">Entra</Link></p>
    </form>
  );
}
