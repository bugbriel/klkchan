"use client";
import { useState } from "react";
import { api, mediaUrl, type User } from "@/lib/api";
import { fitImage } from "@/lib/image";

export default function ProfileEditor({ user, onSaved, onClose }: { user: User; onSaved: () => void; onClose: () => void }) {
  const [name, setName] = useState(user.display_name ?? "");
  const [bio, setBio] = useState(user.bio ?? "");
  const [avatar, setAvatar] = useState(user.avatar_url ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const upload = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError("");
    const fd = new FormData();
    try { fd.append("file", await fitImage(file)); setAvatar((await api<{ url: string }>("/uploads", { method: "POST", body: fd })).url); }
    catch (e) { setError(e instanceof Error ? e.message : "No pudimos subir la foto"); }
    finally { setBusy(false); }
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      await api("/users/me", { method: "PATCH", json: { display_name: name, bio, avatar_url: avatar || null } });
      onSaved(); onClose();
    } catch (e) { setError(e instanceof Error ? e.message : "No pudimos guardar"); setBusy(false); }
  };

  return (
    <form onSubmit={save} className="panel mb-5 space-y-3" aria-label="Editar perfil">
      <div className="flex flex-wrap items-center gap-3">
        {avatar && <img src={mediaUrl(avatar) ?? ""} alt="Tu foto" className="h-14 w-14 rounded-full object-cover" />}
        <label className="text-sm font-bold">Foto de perfil<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" disabled={busy} onChange={e => upload(e.target.files?.[0])} className="mt-1 block text-sm font-normal" /></label>
        {avatar && <button type="button" className="btn btn-white" onClick={() => setAvatar("")}>Quitar foto</button>}
      </div>
      <label className="block text-sm font-bold">Nombre visible<input className="field mt-1 font-normal" maxLength={50} value={name} onChange={e => setName(e.target.value)} /></label>
      <label className="block text-sm font-bold">Sobre ti<textarea className="field mt-1 font-normal" rows={3} maxLength={300} value={bio} onChange={e => setBio(e.target.value)} /></label>
      {error && <p role="alert" className="text-sm font-bold text-red">{error}</p>}
      <div className="flex gap-2"><button className="btn btn-red" disabled={busy}>Guardar</button><button type="button" className="btn btn-white" onClick={onClose}>Cancelar</button></div>
    </form>
  );
}
