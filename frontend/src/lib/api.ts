export const API_ORIGIN = process.env.NEXT_PUBLIC_API_URL ??
  // En producción la web y el API comparten dominio (vercel.json).
  (process.env.NODE_ENV === "production" ? "" : "http://localhost:8000");
const API = `${API_ORIGIN}/api/v1`;

export type Author = { username: string; display_name?: string | null; avatar_url?: string | null; anonymous: boolean; is_verified?: boolean; role?: "admin" | "mod" | null };
export type Post = {
  id: number; community: string; title: string; body: string; kind: string;
  url: string | null; image_url: string | null; author: Author; score: number;
  comment_count: number; my_vote: number; saved?: boolean; tags: string[]; created_at: string;
  edited?: boolean; deleted?: boolean; is_mine?: boolean; can_delete?: boolean; is_spoiler?: boolean;
  pinned?: boolean; can_pin?: boolean;
};
export type Comment = {
  id: number; post_id: number; parent_id: number | null; body: string; author: Author;
  score: number; my_vote: number; created_at: string; replies: Comment[];
  edited?: boolean; deleted?: boolean; is_mine?: boolean; can_delete?: boolean; image_url?: string | null; image_spoiler?: boolean;
};
export type Community = {
  id: number; slug: string; name: string; description: string; kind: string;
  allow_anonymous: boolean; member_count: number; is_member: boolean; archived?: boolean;
  rules?: string[]; can_moderate?: boolean; can_manage?: boolean;
};
export type CommunityTeam = { members: { username: string; role: "moderator" | "admin" }[]; can_manage: boolean };
export type User = {
  id: number; username: string; display_name?: string | null; bio?: string | null; avatar_url?: string | null;
  karma: number; post_count: number; comment_count: number; level: string; badges: string[];
  created_at: string; email?: string; is_admin?: boolean; is_verified?: boolean; is_moderator?: boolean;
};
export type Notification = { id: number; kind: "comment" | "reply" | "mention"; post_id: number; comment_id: number | null; read: boolean; created_at: string; post_title?: string; excerpt?: string };
export type ChatUser = { username: string; display_name?: string | null; avatar_url?: string | null; is_verified?: boolean };
export type ChatMessage = { id: number; mine: boolean; body: string; created_at: string };
export type Conversation = { user: ChatUser; last: ChatMessage; unread: number };
export type Thread = { user: ChatUser; blocked: boolean; messages: ChatMessage[] };
export type ModReport = {
  id: number; target_type: "post" | "comment"; target_id: number; reason: string; status: "open" | "removed" | "dismissed";
  created_at: string; community: string; post_id: number | null; excerpt: string; target_deleted: boolean; report_count: number; reasons: string[]; reporters: number; unreliable_reporters: number;
};
export type ModStats = { open: number; removed: number; dismissed: number; communities: string[] };
export type AdminOverview = {
  users: number; users_7d: number; communities: number; posts: number; posts_24h: number; comments: number;
  comments_24h: number; open_reports: number; pending_campaigns: number;
  last_7_days: { day: string; users: number; posts: number; comments: number }[];
};
export type AdminUser = {
  id: number; username: string; email: string; display_name: string | null; is_admin: boolean; is_verified: boolean;
  suspended_at: string | null; suspended_reason: string | null; created_at: string;
  karma: number; post_count: number; comment_count: number; level: string;
  reports_against_confirmed: number; reports_against_dismissed: number; reports_against_open: number;
  reports_filed_resolved: number; reports_filed_dismissed: number;
};
export type AdminContent = {
  kind: "post" | "comment"; id: number; post_id: number; community: string; author: string | null; is_anonymous: boolean;
  text: string; deleted: boolean; restorable: boolean; reports: number; created_at: string;
};
export type SiteSettings = {
  announcement: string; registrations_open: boolean; read_only: boolean; report_daily_limit: number;
  report_flag_min: number; report_flag_percent: number; report_block_min: number; report_block_percent: number;
};
export type AuditEntry = {
  id: number; actor: string | null; action: string; action_label: string; target_type: string;
  target_id: number | null; target_label: string; detail: string; created_at: string;
};
export type AdminCommunity = {
  id: number; slug: string; name: string; kind: string; member_count: number; post_count: number;
  moderators: string[]; founder: string | null; archived_at: string | null; created_at: string;
};
export type TrendingTag = { name: string; posts: number };
export type TrendingCommunity = { slug: string; name: string; posts_24h: number };

const TOKEN_KEY = "klk_token";
const EPOCH_KEY = "klk_session_epoch";
export const LOGOUT_SIGNAL_KEY = "klk_logout_signal";
const newEpoch = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export function beginSession() { localStorage.setItem(EPOCH_KEY, newEpoch()); }
export function sessionEpoch() {
  let epoch = localStorage.getItem(EPOCH_KEY);
  if (!epoch) { epoch = newEpoch(); localStorage.setItem(EPOCH_KEY, epoch); }
  return epoch;
}
export function handleLogoutSignal(value: string | null) {
  if (!value) return;
  try {
    const signal = JSON.parse(value) as { epoch?: string };
    if (signal.epoch && signal.epoch === localStorage.getItem(EPOCH_KEY)) clearSession();
  } catch { /* Ignore malformed storage events. */ }
}
export const getToken = () => (typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY));
export const setToken = (t: string | null) => {
  if (t) { beginSession(); localStorage.setItem(TOKEN_KEY, t); }
  else localStorage.removeItem(TOKEN_KEY);
};

// La web registra aquí el traductor de los mensajes del servidor (ver lib/i18n-client).
let translateError = (message: string) => message;
export function setErrorTranslator(translator: (message: string) => string) { translateError = translator; }

export class ApiError extends Error {
  constructor(public status: number, message: string, public retryAfter: string | null = null) { super(message); }
}

let refreshing: Promise<void> | null = null;
let generation = 0;
let closing: Promise<boolean> | null = null;
export function clearSession() {
  generation++;
  setToken(null);
  window.dispatchEvent(new Event("klk:logout"));
}

export function renewSession(): Promise<void> {
  if (closing) return Promise.reject(new Error("Cierre de sesión en curso"));
  if (!refreshing) {
    const started = generation;
    const epoch = sessionEpoch();
    refreshing = api<{ access_token: string }>("/auth/refresh", { method: "POST" }).then(t => {
      if (started === generation && epoch === localStorage.getItem(EPOCH_KEY)) localStorage.setItem(TOKEN_KEY, t.access_token);
    }).finally(() => { refreshing = null; });
  }
  return refreshing;
}

export function endSession(): Promise<boolean> {
  if (closing) return closing;
  const originalToken = getToken();
  const epoch = sessionEpoch();
  generation++;
  const run = async () => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // Wait for a rotation to finish so logout revokes the resulting cookie.
      const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error("Tiempo agotado")); }, 10000); });
      await Promise.race([(async () => {
        await refreshing?.catch(() => {});
        if (epoch !== localStorage.getItem(EPOCH_KEY)) throw new Error("La sesión cambió");
        await api("/auth/logout", { method: "POST", signal: controller.signal, headers: { Authorization: originalToken ? `Bearer ${originalToken}` : "" } });
      })(), timeout]);
      return true;
    } catch { return false; }
    finally {
      if (timer) clearTimeout(timer);
      controller.abort();
      // A newly signed-in account must not be cleared by an older logout.
      if (epoch === localStorage.getItem(EPOCH_KEY)) {
        localStorage.setItem(LOGOUT_SIGNAL_KEY, JSON.stringify({ epoch, nonce: newEpoch() }));
        clearSession();
      }
    }
  };
  closing = run().finally(() => { closing = null; });
  return closing;
}

async function cookieRequest(path: string, init: RequestInit, run: () => Promise<Response>): Promise<Response> {
  if (!["/auth/token", "/auth/refresh", "/auth/logout", "/auth/change-password"].includes(path) || typeof navigator === "undefined") return run();
  // The browser applies Set-Cookie before fetch resolves. Keep login, refresh
  // and logout serialized across tabs until that has happened.
  if (!navigator.locks) throw new Error("Este navegador no permite coordinar la sesión entre pestañas.");
  const options: LockOptions = { mode: "exclusive" };
  if (init.signal) options.signal = init.signal;
  return navigator.locks.request("klk-auth-cookie", options, run);
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown; form?: Record<string, string> } = {}, retried = false): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getToken();
  const publicAuth = path.startsWith("/auth/") && path !== "/auth/change-password";
  if (token && (!publicAuth || path === "/auth/logout") && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`);
  headers.set("X-KLK-CSRF", "1");
  let body = init.body;
  if (init.json !== undefined) { headers.set("Content-Type", "application/json"); body = JSON.stringify(init.json); }
  if (init.form) body = new URLSearchParams(init.form);
  const res = await cookieRequest(path, init, () => fetch(`${API}${path}`, { ...init, headers, body, credentials: "include" }));
  if (init.signal?.aborted) throw new DOMException("Cancelada", "AbortError");
  syncClock(res.headers?.get("Date"));
  if (res.status === 401 && token && !publicAuth) {
    if (!retried) {
      try {
        // A late 401 may belong to the token replaced by another request.
        if (getToken() === token) await renewSession();
        if (getToken() && !closing) return await api<T>(path, init, true);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
      }
    }
    if (getToken() === token && !init.signal?.aborted && !closing) {
      clearSession();
      window.location.assign("/login");
    }
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const d = data?.detail;
    const msg = typeof d === "string" ? d : Array.isArray(d) ? d.map((e: { msg: string }) => e.msg).join(". ") : "Algo salió mal";
    throw new ApiError(res.status, translateError(msg), res.headers?.get("Retry-After") ?? null);
  }
  return data as T;
}

export const mediaUrl = (u: string | null) => (u && u.startsWith("/media/") ? `${API_ORIGIN}${u}` : u);

// Si el reloj del equipo va mal, "hace…" se calcula con la hora del servidor (cabecera Date).
let clockSkew = 0;
export function syncClock(serverDate: string | null | undefined) {
  const skew = Date.parse(serverDate ?? "") - Date.now();
  // Diferencias de menos de 30 s son latencia o redondeo de la cabecera.
  if (Number.isFinite(skew)) clockSkew = Math.abs(skew) > 30000 ? skew : 0;
}

export function timeAgo(iso: string, lang: "es" | "en" = "es"): string {
  const parsed = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso : iso + "Z").getTime();
  if (!Number.isFinite(parsed)) return lang === "en" ? "unknown date" : "fecha desconocida";
  const s = Math.max(1, (Date.now() + clockSkew - parsed) / 1000);
  const t: [number, string][] = [[60, "s"], [3600, "min"], [86400, "h"], [2592000, "d"], [31536000, lang === "en" ? "mo" : "mes"], [Infinity, lang === "en" ? "y" : "a"]];
  const div = [1, 60, 3600, 86400, 2592000, 31536000];
  const i = t.findIndex(([lim]) => s < lim);
  const amount = `${Math.floor(s / div[i])} ${t[i][1]}`;
  return lang === "en" ? `${amount} ago` : `hace ${amount}`;
}
