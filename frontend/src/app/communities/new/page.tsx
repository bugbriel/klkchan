"use client";
import { useI18n } from "@/lib/i18n-client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, type Community } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { notifyCommunitiesChanged } from "@/lib/communities";

export default function NewCommunity() {
  const { user, ready } = useAuth();
  const router = useRouter();
  const { t } = useI18n();
  const [f, setF] = useState({ slug: "", name: "", description: "", kind: "tema", allow_anonymous: true });
  const [err, setErr] = useState("");

  if (ready && !user) return <p className="font-bold">{t("Inicia sesión para crear una comunidad.")}</p>;

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    try {
      const c = await api<Community>("/communities", { method: "POST", json: f });
      notifyCommunitiesChanged();
      router.push(`/c/${c.slug}`);
    } catch (e) { setErr((e as Error).message); }
  }

  return (
    <form onSubmit={submit} className="sticker space-y-3 rounded-2xl bg-white p-5">
      <h1 className="font-display text-2xl">{t("Crear comunidad")}</h1>
      <label className="block font-bold">{t("Nombre corto (c/…)")}
        <input className="field mt-1 font-normal" required pattern="[a-z0-9-]{3,40}" value={f.slug}
          onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase() })} placeholder={t("mi-sector")} />
        <span className="text-xs font-normal text-muted">{t("Minúsculas, números y guiones (3–40).")}</span>
      </label>
      <label className="block font-bold">{t("Nombre")}
        <input className="field mt-1 font-normal" required minLength={3} maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </label>
      <label className="block font-bold">{t("Descripción")}
        <textarea className="field mt-1 font-normal" maxLength={500} rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      </label>
      <label className="block font-bold">{t("Tipo")}
        <select className="field mt-1 font-normal" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
          <option value="tema">{t("Tema")}</option><option value="provincia">{t("Provincia")}</option>
          <option value="municipio">{t("Municipio")}</option><option value="diaspora">{t("Diáspora")}</option>
        </select>
      </label>
      <label className="flex items-center gap-2 font-bold">
        <input type="checkbox" checked={f.allow_anonymous} onChange={(e) => setF({ ...f, allow_anonymous: e.target.checked })} />
        {t("Permitir publicaciones anónimas")}
      </label>
      {err && <p className="font-bold text-red" role="alert">{t(err)}</p>}
      <button className="btn btn-red">{t("Crear comunidad")}</button>
    </form>
  );
}
