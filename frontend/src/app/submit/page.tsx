"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import Icon from "@/components/Icon";
import TextEditor from "@/components/TextEditor";
import { api, ApiError, mediaUrl, type Community, type Post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { pastedImage, uploadImage } from "@/lib/upload";

const TABS = [["text", "Texto", "text"], ["image", "Imagen", "image"], ["link", "Enlace", "link"]] as const;
type Tab = (typeof TABS)[number][0];

function Form() {
  const { user, ready } = useAuth();
  const router = useRouter();
  const { t } = useI18n();
  const preset = useSearchParams().get("c") ?? "";
  const [communities, setCommunities] = useState<Community[]>([]);
  const [slug, setSlug] = useState(preset);
  const [tab, setTab] = useState<Tab>("text");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [anonymous, setAnonymous] = useState(false);
  const [spoiler, setSpoiler] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    api<Community[]>("/communities?limit=100")
      .then(list => { setCommunities(list); if (!preset && list[0]) setSlug(list[0].slug); })
      .catch(() => {});
  }, [preset]);

  if (ready && !user) return <p className="font-bold"><Link href="/login" className="text-red underline">{t("Inicia sesión")}</Link> {t("para publicar.")}</p>;

  const community = communities.find(c => c.slug === slug);
  const rules = community?.rules ?? [];

  async function upload(file: File) {
    setError(""); setUploading(true);
    try { setImage(await uploadImage(file)); }
    catch (e) { setError((e as Error).message); }
    finally { setUploading(false); }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (tab === "image" && !image) return setError("Adjunta una imagen o cambia de pestaña.");
    if (tab === "link" && !url) return setError("Escribe el enlace o cambia de pestaña.");
    setBusy(true);
    try {
      const post = await api<Post>(`/communities/${slug}/posts`, {
        method: "POST",
        json: {
          title, body,
          url: tab === "link" ? url : null,
          image_url: tab === "image" ? image : null,
          is_anonymous: anonymous && !!community?.allow_anonymous,
          is_spoiler: spoiler,
        },
      });
      window.dispatchEvent(new Event("klk:post-created"));
      router.push(`/post/${post.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Error al publicar");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel space-y-3" onPasteCapture={e => {
      const file = pastedImage(e);
      if (!file) return;
      e.preventDefault(); e.stopPropagation();
      setTab("image"); void upload(file);
    }}>
      {rules.length > 0 && (
        <details className="submit-rules" open>
          <summary>{t("Reglas de c/{slug}", { slug })}</summary>
          <ol className="rules-list">{rules.map((rule, i) => <li key={i}>{rule}</li>)}</ol>
        </details>
      )}
      <h1 className="text-2xl font-extrabold">{t("Crear publicación")}</h1>
      <label className="block font-bold">{t("Comunidad")}
        <select className="field mt-1 font-normal" value={slug} onChange={e => setSlug(e.target.value)} required>
          {communities.map(c => <option key={c.slug} value={c.slug}>c/{c.slug} — {c.name}</option>)}
        </select>
      </label>
      <label className="block font-bold">{t("Título")}
        <input className="field mt-1 font-normal" required minLength={3} maxLength={200} value={title} onChange={e => setTitle(e.target.value)} />
      </label>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <label className="tag-chip"><input type="checkbox" checked={spoiler} onChange={e => setSpoiler(e.target.checked)} /><Icon name="eyeOff" width={16} height={16} />{t("Marcar como spoiler")}</label>
        <span className="text-sm text-muted">{t("Tapa el texto y la imagen hasta que alguien quiera verlos.")}</span>
      </div>
      <div className="submit-tabs" role="tablist" aria-label={t("Tipo de publicación")}>
        {TABS.map(([id, label, icon]) => (
          <button type="button" role="tab" key={id} aria-selected={tab === id} onClick={() => setTab(id)}><Icon name={icon} width={16} height={16} />{t(label)}</button>
        ))}
      </div>
      {tab === "image" && (
        <div>
          <p className="mb-2 text-sm text-muted">{t("Elige una foto o pégala con Ctrl+V.")}</p>
          <label className="btn btn-white cursor-pointer"><Icon name="image" /> {t(uploading ? "Subiendo…" : "Adjuntar imagen")}
            <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="sr-only" onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void upload(file); }} />
          </label>
          {image && (
            <div className="mt-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaUrl(image) ?? ""} alt={t("Vista previa")} className="post-image" />
              <button type="button" className="mt-1 text-sm font-bold underline" onClick={() => setImage(null)}>{t("Quitar imagen")}</button>
            </div>
          )}
        </div>
      )}
      {tab === "link" && (
        <label className="block font-bold">{t("Enlace")}
          <input className="field mt-1 font-normal" type="url" placeholder="https://…" value={url} onChange={e => setUrl(e.target.value)} />
        </label>
      )}
      {tab !== "link" && (
        <TextEditor label={t(tab === "text" ? "Texto" : "Descripción (opcional)")} rows={tab === "text" ? 7 : 3} maxLength={20000} counter value={body} onChange={setBody} />
      )}
      {community?.allow_anonymous && (
        <label className="flex items-center gap-2 font-bold">
          <input type="checkbox" checked={anonymous} onChange={e => setAnonymous(e.target.checked)} /> <Icon name="mask" width={18} height={18} /> {t("Publicar en anónimo")}
        </label>
      )}
      {error && <p className="font-bold text-red" role="alert">{t(error)}</p>}
      {/* Sin la lista de comunidades el envío no haría nada. */}
      <button className="btn btn-red" disabled={busy || uploading || !communities.length}>{t("Publicar")}</button>
    </form>
  );
}

export default function Submit() {
  return <Suspense><Form /></Suspense>;
}
