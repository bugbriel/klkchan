"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, clearSession } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import PasswordInput from "./PasswordInput";

export default function PasswordForm({ mode }: { mode: "forgot" | "reset" | "change" }) {
  const { user, ready } = useAuth();
  const { t } = useI18n();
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
  if (mode === "change" && ready && !user && !done) return <p className="panel"><Link href="/login?next=/settings/account" className="font-bold underline">{t("Inicia sesión para cambiar tu contraseña.")}</Link></p>;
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
  return <form onSubmit={submit} className={mode === "change" ? "panel space-y-3" : "sticker mx-auto max-w-md space-y-3 rounded-2xl bg-white p-6"}>
    {mode === "change"
      ? <><h2 className="text-lg font-bold">{t("Cambiar contraseña")}</h2>{!done && <p className="text-sm text-muted">{t("Al cambiarla se cerrará tu sesión en todos los dispositivos, también en este.")}</p>}</>
      : <h1 className="font-display text-2xl">{t(mode === "forgot" ? "Recuperar acceso" : "Restablecer contraseña")}</h1>}
    {!done && <>
      {mode === "forgot" ? <label className="block font-bold">{t("Correo")}<input className="field mt-1 font-normal" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label> : <>
        {mode === "change" && <div><label className="block font-bold" htmlFor="old-password">{t("Contraseña actual")}</label><PasswordInput id="old-password" description="contraseña actual" className="field mt-1 font-normal" autoComplete="current-password" required value={old} onChange={e => setOld(e.target.value)} /></div>}
        <div><label className="block font-bold" htmlFor="new-password">{t("Nueva contraseña")}</label><PasswordInput id="new-password" description="nueva contraseña" className="field mt-1 font-normal" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={e => setPassword(e.target.value)} /></div>
        <div><label className="block font-bold" htmlFor="confirm-password">{t("Confirmar contraseña")}</label><PasswordInput id="confirm-password" description="confirmar contraseña" className="field mt-1 font-normal" autoComplete="new-password" required minLength={8} maxLength={128} value={confirm} onChange={e => setConfirm(e.target.value)} /></div>
      </>}
      {mode === "reset" && !token && <p role="alert">{t("El enlace no contiene un token. Solicita otro enlace de recuperación.")}</p>}
      <button className={`btn btn-red ${mode === "change" ? "" : "w-full"}`} disabled={busy || (mode === "reset" && !token)}>{t(busy ? "Enviando…" : mode === "forgot" ? "Enviar enlace" : "Guardar contraseña")}</button>
    </>}
    {error && <p role="alert" className="text-red">{t(error)}</p>}
    {message && <p role="status">{t(message)}</p>}
    <div className="flex flex-wrap justify-between gap-x-4 text-sm font-bold">
      {mode === "change" && !done
        ? <Link href="/forgot-password" className="py-1.5 underline">{t("Olvidé mi contraseña")}</Link>
        : <Link href={mode === "change" ? "/login?next=/settings/account" : "/login"} className="py-1.5 underline">{t("Volver a Entrar")}</Link>}
      {mode === "reset" && !done && <Link href="/forgot-password" className="py-1.5 underline">{t("Pedir otro enlace")}</Link>}
    </div>
  </form>;
}
