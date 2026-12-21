"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { api, ApiError, type Community, type Post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import Icon from "@/components/Icon";
import Markdown from "@/lib/markdown";
import { mediaUrl } from "@/lib/api";

function Form() {
  const { user, ready } = useAuth();
  const router = useRouter();
  const preset = useSearchParams().get("c") ?? "";
  const [comms, setComms] = useState<Community[]>([]);
  const [slug, setSlug] = useState(preset);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [anon, setAnon] = useState(false);
  const [tab, setTab] = useState<"text" | "image" | "link">("text");
  const [preview, setPreview] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Community[]>("/communities?limit=100").then((l) => { setComms(l); if (!preset && l[0]) setSlug(l[0].slug); }).catch(() => {});
  }, [preset]);

  const current = comms.find((c) => c.slug === slug);

  if (ready && !user) return <p className="font-bold"><Link href="/login" className="text-red underline">Inicia sesión</Link> para publicar.</p>;

  async function upload(file: File) {
    setErr("");
    const fd = new FormData(); fd.append("file", file);
    try { const d = await api<{ url: string }>("/uploads", { method: "POST", body: fd }); setImage(d.url); }
    catch (e) { setErr((e as Error).message); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (tab === "image" && !image) { setErr("Adjunta una imagen o cambia de pestaña."); return; }
    if (tab === "link" && !url) { setErr("Escribe el enlace o cambia de pestaña."); return; }
    setBusy(true);
    try {
      const p = await api<Post>(`/communities/${slug}/posts`, {
        method: "POST",
        json: { title, body, url: tab === "link" ? url || null : null, image_url: tab === "image" ? image : null, is_anonymous: anon && !!current?.allow_anonymous },
      });
      router.push(`/post/${p.id}`);
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Error al publicar"); setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="panel space-y-3">
      {(() => {
        const rules = comms.find(c => c.slug === slug)?.rules ?? [];
        return rules.length > 0 && (
          <details className="submit-rules" open>
            <summary>Reglas de c/{slug}</summary>
            <ol className="rules-list">{rules.map((r, i) => <li key={i}>{r}</li>)}</ol>
          </details>
        );
      })()}
      <h1 className="text-2xl font-extrabold">Crear publicación</h1>
      <label className="block font-bold">Comunidad
        <select className="field mt-1 font-normal" value={slug} onChange={(e) => setSlug(e.target.value)} required>
          {comms.map((c) => <option key={c.slug} value={c.slug}>c/{c.slug} — {c.name}</option>)}
        </select>
      </label>
      <label className="block font-bold">Título
        <input className="field mt-1 font-normal" required minLength={3} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <div className="submit-tabs" role="tablist" aria-label="Tipo de publicación">
        {([["text", "Texto", "text"], ["image", "Imagen", "image"], ["link", "Enlace", "link"]] as const).map(([id, label, icon]) => (
          <button type="button" role="tab" key={id} aria-selected={tab === id} onClick={() => setTab(id)}><Icon name={icon} width={16} height={16} />{label}</button>
        ))}
      </div>
      {tab === "text" && (
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="post-body" className="font-bold">Texto (usa #hashtags y **markdown**)</label>
            <button type="button" className="text-sm font-bold underline" onClick={() => setPreview(!preview)}>{preview ? "Editar" : "Vista previa"}</button>
          </div>
          {preview
            ? <div className="field mt-1 min-h-32">{body.trim() ? <Markdown text={body} /> : <span className="text-muted">Nada que mostrar todavía.</span>}</div>
            : <textarea id="post-body" className="field mt-1 font-normal" rows={7} maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)} />}
          <p className="mt-1 text-xs text-muted">{body.length}/20000 · **negrita**, *cursiva*, `código`, &gt; cita, - lista</p>
        </div>
      )}
      {tab === "image" && (
        <div>
          <label className="btn btn-white cursor-pointer">📷 Adjuntar imagen
            <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </label>
          {image && (
            <div className="mt-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaUrl(image) ?? ""} alt="Vista previa" className="post-image" />
              <button type="button" className="mt-1 text-sm font-bold underline" onClick={() => setImage(null)}>Quitar imagen</button>
            </div>
          )}
          <label className="mt-3 block font-bold">Descripción (opcional)
            <textarea className="field mt-1 font-normal" rows={3} maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)} />
          </label>
        </div>
      )}
      {tab === "link" && (
        <label className="block font-bold">Enlace
          <input className="field mt-1 font-normal" type="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
      )}
      {current?.allow_anonymous && (
        <label className="flex items-center gap-2 font-bold">
          <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} /> 🎭 Publicar en anónimo
        </label>
      )}
      {err && <p className="font-bold text-red" role="alert">{err}</p>}
      <button className="btn btn-red" disabled={busy}>Publicar</button>
    </form>
  );
}

export default function Submit() {
  return <Suspense><Form /></Suspense>;
}
