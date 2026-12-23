import { hideSpoilers } from "./spoiler";

// Direcciones para el código que corre en el servidor (metadatos y sitemap).
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const SITE_URL = host ? `https://${host}` : "http://localhost:3000";
const API_BASE = process.env.BACKEND_URL?.replace(/\/+$/, "") ?? (host ? SITE_URL : "http://localhost:8000");

/** Lectura pública sin sesión. Devuelve null si falla: los metadatos nunca rompen la página. */
export async function publicApi<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_BASE}/api/v1${path}`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Resumen de una línea, sin símbolos de Markdown. */
export function excerpt(body: string, max = 160): string {
  const text = hideSpoilers(body)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^\s*(#{1,6}|>|[-*]|\d+[.)])\s+/gm, "")
    .replace(/\*\*|__|~~|`|\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}
