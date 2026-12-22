"use client";
import { useState } from "react";
import { mediaUrl } from "@/lib/api";

// Foto del autor; sin foto (o si no carga) se muestra su inicial.
export default function AuthorAvatar({ name, url }: { name: string; url?: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  const src = mediaUrl(url ?? null);
  return src && src !== failed
    ? <img src={src} alt="" loading="lazy" className="author-avatar" onError={() => setFailed(src)} />
    : <span aria-hidden="true" className="author-avatar author-initial">{name[0]?.toUpperCase()}</span>;
}
