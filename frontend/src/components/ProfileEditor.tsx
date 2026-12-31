"use client";
import { useI18n } from "@/lib/i18n-client";
import { useState } from "react";
import { api, mediaUrl, type User } from "@/lib/api";
import { uploadImage } from "@/lib/upload";
import Icon from "./Icon";

export default function ProfileEditor({ user, onSaved }: { user: User; onSaved: () => void }) {
  const { t } = useI18n();
  const [name, setName] = useState(user.display_name ?? "");
  const [bio, setBio] = useState(user.bio ?? "");
  const [avatar, setAvatar] = useState(user.avatar_url ?? "");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const edit = (change: () => void) => { change(); setNotice(""); };

  const upload = async (file?: File) => {
    if (!file) return;
    setBusy(true); setUploading(true); setError(""); setNotice("");
    try { setAvatar(await uploadImage(file)); setNotice("Foto lista. Guarda los cambios para usarla."); }
    catch (e) { setError(e instanceof Error ? e.message : "No pudimos subir la foto"); }
    finally { setBusy(false); setUploading(false); }
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/users/me", { method: "PATCH", json: { display_name: name, bio, avatar_url: avatar || null } });
      setNotice("Perfil guardado."); onSaved();
    } catch (e) { setError(e instanceof Error ? e.message : "No pudimos guardar"); }
    finally { setBusy(false); }
  };

  return (
    <form onSubmit={save} className="panel space-y-3" aria-label={t("Editar perfil")}>
      <div className="flex flex-wrap items-center gap-3">
        {avatar && <img src={mediaUrl(avatar) ?? ""} alt={t("Tu foto")} className="h-14 w-14 rounded-full object-cover" />}
        {/* El selector nativo usa el idioma del navegador, no el de la página. */}
        <div>
          <p className="text-sm font-bold">{t("Foto de perfil")}</p>
          <label className="attach-button mt-1">
            <Icon name="image" width={18} height={18} />{t(uploading ? "Subiendo…" : avatar ? "Cambiar foto" : "Elegir foto")}
            <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="sr-only" disabled={busy}
              onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; void upload(file); }} />
          </label>
        </div>
        {avatar && <button type="button" className="btn btn-white" disabled={busy} onClick={() => edit(() => setAvatar(""))}>{t("Quitar foto")}</button>}
      </div>
      <label className="block text-sm font-bold">{t("Nombre visible")}<input className="field mt-1 font-normal" maxLength={50} value={name} onChange={e => edit(() => setName(e.target.value))} /></label>
      <label className="block text-sm font-bold">{t("Sobre ti")}<textarea className="field mt-1 font-normal" rows={3} maxLength={300} value={bio} onChange={e => edit(() => setBio(e.target.value))} /></label>
      {error && <p role="alert" className="text-sm font-bold text-red">{t(error)}</p>}
      <p role="status" className="settings-status">{notice && t(notice)}</p>
      <button className="btn btn-red" disabled={busy}>{t(busy && !uploading ? "Guardando…" : "Guardar cambios")}</button>
    </form>
  );
}
