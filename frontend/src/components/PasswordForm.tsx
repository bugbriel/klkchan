"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, clearSession } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import PasswordInput from "./PasswordInput";

export default function PasswordForm({ mode }: { mode: "forgot" | "reset" | "change" }) {
  const { user, ready } = useAuth();
  const [email, setEmail] = useState("");
  const [old, setOld] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (mode === "reset") {
      const received = new URLSearchParams(window.location.hash.slice(1)).get("token");
      if (received) setToken(received);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [mode]);
  if (mode === "change" && ready && !user && !done) return <Link href="/login">Inicia sesión para cambiar tu contraseña.</Link>;
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (mode !== "forgot" && password !== confirm) { setError("Las contraseñas no coinciden."); return; }
    setBusy(true);
    try {
      const result = await api<{ message: string } | undefined>(`/auth/${mode === "forgot" ? "forgot-password" : mode === "reset" ? "reset-password" : "change-password"}`, {
        method: mode === "change" ? "PATCH" : "POST",
        json: mode === "forgot" ? { email } : mode === "reset" ? { token, new_password: password } : { old_password: old, new_password: password },
      });
      setDone(true);
      setMessage(result?.message ?? "Contraseña cambiada. Inicia sesión con la nueva contraseña.");
      if (mode !== "forgot") clearSession();
      setPassword(""); setOld(""); setConfirm(""); setToken("");
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="sticker mx-auto max-w-md space-y-3 rounded-2xl bg-white p-6">
    <h1 className="font-display text-2xl">{mode === "forgot" ? "Recuperar acceso" : mode === "reset" ? "Restablecer contraseña" : "Cambiar contraseña"}</h1>
    {!done && <>
      {mode === "forgot" ? <label className="block font-bold">Correo<input className="field" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label> : <>
        {mode === "change" && <div><label className="block font-bold" htmlFor="old-password">Contraseña actual</label><PasswordInput id="old-password" description="contraseña actual" className="field" autoComplete="current-password" required value={old} onChange={e => setOld(e.target.value)} /></div>}
        <div><label className="block font-bold" htmlFor="new-password">Nueva contraseña</label><PasswordInput id="new-password" description="nueva contraseña" className="field" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={e => setPassword(e.target.value)} /></div>
        <div><label className="block font-bold" htmlFor="confirm-password">Confirmar contraseña</label><PasswordInput id="confirm-password" description="confirmar contraseña" className="field" autoComplete="new-password" required minLength={8} maxLength={128} value={confirm} onChange={e => setConfirm(e.target.value)} /></div>
      </>}
      {mode === "reset" && !token && <p role="alert">El enlace no contiene un token. Solicita otro enlace de recuperación.</p>}
      <button className="btn btn-red w-full" disabled={busy || (mode === "reset" && !token)}>{busy ? "Enviando…" : "Continuar"}</button>
    </>}
    {error && <p role="alert" className="text-red">{error}</p>}
    {message && <p role="status">{message}</p>}
    <Link href="/login" className="block underline">Volver al login</Link>
    <Link href="/forgot-password" className="block underline">Solicitar un enlace de recuperación</Link>
  </form>;
}
