"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { api, ApiError, API_ORIGIN, getToken, type Community, type Post } from "@/lib/api";
import { useAuth } from "@/lib/auth";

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
    const res = await fetch(`${API_ORIGIN}/api/v1/uploads`, { method: "POST", headers: { Authorization: `Bearer ${getToken()}` }, body: fd });
    const d = await res.json().catch(() => null);
    if (!res.ok) { setErr(typeof d?.detail === "string" ? d.detail : "No se pudo subir la imagen"); return; }
    setImage(d.url);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      const p = await api<Post>(`/communities/${slug}/posts`, {
        method: "POST",
        json: { title, body, url: url || null, image_url: image, is_anonymous: anon && !!current?.allow_anonymous },
      });
      router.push(`/post/${p.id}`);
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Error al publicar"); setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="sticker space-y-3 rounded-2xl bg-white p-5">
      <h1 className="font-display text-2xl">Nueva publicación</h1>
      <label className="block font-bold">Comunidad
        <select className="field mt-1 font-normal" value={slug} onChange={(e) => setSlug(e.target.value)} required>
          {comms.map((c) => <option key={c.slug} value={c.slug}>c/{c.slug} — {c.name}</option>)}
        </select>
      </label>
      <label className="block font-bold">Título
        <input className="field mt-1 font-normal" required minLength={3} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="block font-bold">Texto (usa #hashtags)
        <textarea className="field mt-1 font-normal" rows={6} maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      <label className="block font-bold">Enlace (opcional)
        <input className="field mt-1 font-normal" type="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
      </label>
      <div>
        <label className="btn btn-white cursor-pointer">📷 Adjuntar imagen
          <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </label>
        {image && <span className="ml-3 text-sm font-bold">✔ Imagen lista <button type="button" className="underline" onClick={() => setImage(null)}>quitar</button></span>}
      </div>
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
