export const API_ORIGIN = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const API = `${API_ORIGIN}/api/v1`;

export type Author = { username: string; display_name?: string | null; avatar_url?: string | null; anonymous: boolean };
export type Post = {
  id: number; community: string; title: string; body: string; kind: string;
  url: string | null; image_url: string | null; author: Author; score: number;
  comment_count: number; my_vote: number; tags: string[]; created_at: string;
};
export type Comment = {
  id: number; post_id: number; parent_id: number | null; body: string; author: Author;
  score: number; my_vote: number; created_at: string; replies: Comment[];
};
export type Community = {
  id: number; slug: string; name: string; description: string; kind: string;
  allow_anonymous: boolean; member_count: number; is_member: boolean;
};
export type User = {
  id: number; username: string; display_name?: string | null; bio?: string | null;
  karma: number; post_count: number; comment_count: number; level: string; badges: string[];
  created_at: string; email?: string;
};
export type Notification = { id: number; kind: "comment" | "reply"; post_id: number; comment_id: number | null; read: boolean; created_at: string };
export type TrendingTag = { name: string; posts: number };
export type TrendingCommunity = { slug: string; name: string; posts_24h: number };

const TOKEN_KEY = "klk_token";
const REFRESH_KEY = "klk_refresh";
export type Tokens = { access_token: string; refresh_token: string; expires_in: number };
const stored = (k: string) => (typeof window === "undefined" ? null : localStorage.getItem(k));
export const getToken = () => stored(TOKEN_KEY);
export const hasSession = () => !!(stored(TOKEN_KEY) || stored(REFRESH_KEY));
export function saveTokens(t: Tokens | null) {
  if (t) { localStorage.setItem(TOKEN_KEY, t.access_token); localStorage.setItem(REFRESH_KEY, t.refresh_token); }
  else { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(REFRESH_KEY); }
}

// El token de acceso dura poco: al recibir 401 se pide un par nuevo y se repite la petición.
// Una sola renovación a la vez: el servidor cierra la sesión si un token de renovación se usa dos veces.
let refreshing: Promise<boolean> | null = null;
function renewSession(): Promise<boolean> {
  const refresh_token = stored(REFRESH_KEY);
  if (!refresh_token) return Promise.resolve(false);
  refreshing ??= fetch(`${API}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token }),
  })
    .then(async (res) => {
      if (!res.ok) { if (res.status === 401) saveTokens(null); return false; }
      saveTokens(await res.json());
      return true;
    })
    .catch(() => false)
    .finally(() => { refreshing = null; });
  return refreshing;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

type ApiInit = RequestInit & { json?: unknown; form?: Record<string, string> };

export async function api<T>(path: string, init: ApiInit = {}, retried = false): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let body = init.body;
  if (init.json !== undefined) { headers.set("Content-Type", "application/json"); body = JSON.stringify(init.json); }
  if (init.form) body = new URLSearchParams(init.form);
  const res = await fetch(`${API}${path}`, { ...init, headers, body });
  if (res.status === 401 && !retried && !path.startsWith("/auth/") && (await renewSession())) {
    return api<T>(path, init, true);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const d = data?.detail;
    const msg = typeof d === "string" ? d : Array.isArray(d) ? d.map((e: { msg: string }) => e.msg).join(". ") : "Algo salió mal";
    throw new ApiError(res.status, msg);
  }
  return data as T;
}

export const mediaUrl = (u: string | null) => (u && u.startsWith("/media/") ? `${API_ORIGIN}${u}` : u);

export function timeAgo(iso: string): string {
  const s = Math.max(1, (Date.now() - new Date(iso.endsWith("Z") || iso.includes("+") ? iso : iso + "Z").getTime()) / 1000);
  const t: [number, string][] = [[60, "s"], [3600, "min"], [86400, "h"], [2592000, "d"], [31536000, "mes"], [Infinity, "a"]];
  const div = [1, 60, 3600, 86400, 2592000, 31536000];
  const i = t.findIndex(([lim]) => s < lim);
  return `hace ${Math.floor(s / div[i])} ${t[i][1]}`;
}
