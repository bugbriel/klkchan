"use client";
import { useState } from "react";
import { api, clearSession, type User } from "@/lib/api";
import { useI18n } from "@/lib/i18n-client";
import PasswordInput from "./PasswordInput";

export default function DeleteAccount({ user }: { user: User }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const withPassword = user.has_password !== false;

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      await api("/users/me/delete", { method: "POST", json: { username: name, password: withPassword ? password : null } });
      clearSession();
      window.location.assign("/");
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  return (
    <section className="panel space-y-3" aria-labelledby="delete-title">
      <h2 id="delete-title" className="text-lg font-bold">{t("Eliminar mi cuenta")}</h2>
      <p className="text-sm text-muted">{t("Se borran tu correo, tu perfil y los mensajes que enviaste. Tus publicaciones y comentarios se quedan como «usuario eliminado»; si no los quieres, bórralos antes. No se puede deshacer.")}</p>
      {!open
        ? <button type="button" className="btn btn-white" onClick={() => setOpen(true)}>{t("Eliminar mi cuenta")}</button>
        : <form onSubmit={submit} className="space-y-3">
          <label className="block font-bold">{t("Escribe tu nombre de usuario para confirmar")}: {user.username}
            <input className="field mt-1 font-normal" autoComplete="off" required value={name} onChange={e => setName(e.target.value)} /></label>
          {withPassword && <div><label className="block font-bold" htmlFor="delete-password">{t("Contraseña actual")}</label>
            <PasswordInput id="delete-password" description="contraseña actual" className="field mt-1 font-normal" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></div>}
          {error && <p role="alert" className="text-sm font-bold text-red">{t(error)}</p>}
          <div className="flex flex-wrap gap-3">
            <button className="btn btn-red" disabled={busy || name.trim().toLowerCase() !== user.username.toLowerCase() || (withPassword && !password)}>{t("Eliminar para siempre")}</button>
            <button type="button" className="btn btn-white" onClick={() => { setOpen(false); setName(""); setPassword(""); setError(""); }}>{t("Cancelar")}</button>
          </div>
        </form>}
    </section>
  );
}
