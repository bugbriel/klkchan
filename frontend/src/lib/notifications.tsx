"use client";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, ApiError, type Notification } from "./api";
import { useAuth } from "./auth";

type Feed = { list: Notification[]; hasMore: boolean; loaded: boolean };
type State = { feeds: Feed[]; count: number; loading: boolean; error: string; busy: boolean; refresh: () => Promise<void>; more: (unread?: boolean) => Promise<void>; ensure: (unread: boolean) => void; read: (id: number) => Promise<boolean>; readAll: () => Promise<void> };
const Context = createContext<State>(null!);
export const useNotifications = () => useContext(Context);
const PAGE = 30;
const INTERVAL = 45000;
const empty = (): Feed => ({ list: [], hasMore: false, loaded: false });

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  // Los avisos de una cuenta se descartan al salir o cambiar de cuenta. Cuando la sesión
  // solo termina de cargar no se reinicia: la clave remonta toda la página y borraría lo escrito.
  const [session, setSession] = useState({ id: user?.id, generation: 0 });
  // En Ajustes se espera a salir de la página o a que entre otra cuenta: ahí se confirma el cambio de contraseña
  // (que cierra la sesión) y no se borra un formulario a medias.
  const path = usePathname();
  const waiting = !user && path.startsWith("/settings/");
  if (user?.id !== session.id && !waiting) setSession({ id: user?.id, generation: session.generation + (session.id === undefined ? 0 : 1) });
  return <NotificationsState key={session.generation}>{children}</NotificationsState>;
}

function NotificationsState({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [feeds, setFeeds] = useState<Feed[]>([empty(), empty()]);
  const feedsRef = useRef(feeds);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const alive = useRef(false);
  const controllers = useRef(new Set<AbortController>());
  const reads = useRef(new Set<AbortController>());
  const active = useRef<Promise<void> | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pendingWrites = useRef(0);
  const failures = useRef(0);
  const retryAt = useRef(0);
  const revision = useRef(0);
  const updateFeeds = (value: Feed[]) => { feedsRef.current = value; setFeeds(value); };

  const cancelReads = () => { revision.current++; reads.current.forEach(c => c.abort()); reads.current.clear(); active.current = null; };
  const request = async <T,>(path: string, method = "GET"): Promise<T> => {
    const controller = new AbortController(); controllers.current.add(controller);
    if (method === "GET") reads.current.add(controller);
    const timeout = setTimeout(() => controller.abort(), 15000);
    try { return await api<T>(path, { method, signal: controller.signal }); }
    finally { clearTimeout(timeout); controllers.current.delete(controller); reads.current.delete(controller); }
  };
  const fail = (e: unknown) => {
    if (!alive.current) return;
    failures.current++;
    if (e instanceof ApiError && e.retryAfter) {
      const seconds = Number(e.retryAfter);
      const deadline = Number.isFinite(seconds) ? Date.now() + seconds * 1000 : Date.parse(e.retryAfter);
      if (Number.isFinite(deadline)) retryAt.current = Math.max(Date.now(), deadline);
    }
    setError(e instanceof ApiError && e.status === 403 ? "No tienes permiso para consultar estas notificaciones." : e instanceof ApiError && e.status === 429 ? "Demasiadas solicitudes. Inténtalo más tarde." : "No se pudieron actualizar las notificaciones. Inténtalo de nuevo.");
  };

  const refresh = useCallback((): Promise<void> => {
    if (!user || !alive.current || pendingWrites.current || Date.now() < retryAt.current) return Promise.resolve();
    if (active.current) return active.current;
    const version = revision.current;
    setLoading(true);
    const run = async () => {
      try {
        const old = feedsRef.current;
        const load = async (index: number): Promise<Feed> => {
          if (index && !old[index].loaded) return old[index];
          const boundary = old[index].list.at(-1)?.id;
          let result: Notification[] = [], last: Notification[] = [];
          do {
            const cursor = result.at(-1)?.id;
            last = await request<Notification[]>(`/notifications?limit=${PAGE}${index ? "&unread_only=true" : ""}${cursor ? `&before_id=${cursor}` : ""}`);
            result = result.concat(last);
          } while (last.length === PAGE && boundary !== undefined && result.at(-1)!.id > boundary);
          return { list: result, hasMore: last.length === PAGE, loaded: true };
        };
        const [all, unread, total] = await Promise.all([load(0), load(1), request<{count: number}>("/notifications/unread-count")]);
        if (!alive.current || version !== revision.current) return;
        updateFeeds([all, unread]); setCount(total.count); setError(""); failures.current = 0; retryAt.current = 0;
      } catch (e) { if (alive.current && version === revision.current) fail(e); }
      finally { if (alive.current && version === revision.current) { active.current = null; setLoading(false); } }
    };
    const promise = run(); active.current = promise; return promise;
  }, [user?.id]);

  useEffect(() => {
    alive.current = true;
    if (!user) return () => { alive.current = false; cancelReads(); controllers.current.forEach(c => c.abort()); };
    void refresh();
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const schedule = () => { const delay = Math.max(Math.min(INTERVAL * 2 ** failures.current, 300000), retryAt.current - Date.now()); timer = setTimeout(async () => { if (!document.hidden) await refresh(); if (!stopped) schedule(); }, delay); };
    const focus = () => { if (!document.hidden) void refresh(); };
    window.addEventListener("focus", focus); window.addEventListener("klk:retry-network", focus); document.addEventListener("visibilitychange", focus); schedule();
    return () => { stopped = true; alive.current = false; cancelReads(); controllers.current.forEach(c => c.abort()); clearTimeout(timer); window.removeEventListener("focus", focus); window.removeEventListener("klk:retry-network", focus); document.removeEventListener("visibilitychange", focus); };
  }, [user?.id, refresh]);

  const ensure = (unread: boolean) => {
    const index = unread ? 1 : 0;
    if (feedsRef.current[index].loaded) return;
    const start = () => {
      if (!alive.current || feedsRef.current[index].loaded) return;
      const next = [...feedsRef.current]; next[index] = { ...next[index], loaded: true }; updateFeeds(next); void refresh();
    };
    if (active.current) void active.current.then(start); else start();
  };
  const more = async (unread = false) => {
    if (!user || pendingWrites.current || Date.now() < retryAt.current) return;
    if (active.current) await active.current;
    const index = unread ? 1 : 0, feed = feedsRef.current[index];
    if (!alive.current || !feed.hasMore || !feed.list.length || active.current) return;
    const version = revision.current; setLoading(true);
    const run = async () => {
      try {
        const items = await request<Notification[]>(`/notifications?limit=${PAGE}${unread ? "&unread_only=true" : ""}&before_id=${feed.list.at(-1)!.id}`);
        if (!alive.current || version !== revision.current) return;
        const next = [...feedsRef.current], seen = new Set(next[index].list.map(n => n.id));
        next[index] = { list: [...next[index].list, ...items.filter(n => !seen.has(n.id))], hasMore: items.length === PAGE, loaded: true };
        updateFeeds(next); setError("");
      } catch (e) { if (alive.current && version === revision.current) fail(e); }
      finally { if (alive.current && version === revision.current) { active.current = null; setLoading(false); } }
    };
    const promise = run(); active.current = promise; await promise;
  };
  const change = (id?: number): Promise<boolean> => {
    pendingWrites.current++; setBusy(true); cancelReads(); setLoading(false);
    const work = queue.current.then(async () => {
      if (!alive.current || !user) return false;
      try {
        await request(id === undefined ? "/notifications/read" : `/notifications/${id}/read`, "POST");
        if (!alive.current) return false;
        const next = feedsRef.current.map((feed, index) => ({ ...feed, list: feed.list.map(n => id === undefined || n.id === id ? { ...n, read: true } : n).filter(n => !index || !n.read) }));
        updateFeeds(next); setError(""); return true;
      } catch (e) { if (alive.current) fail(e); return false; }
    });
    queue.current = work;
    return work.finally(() => { pendingWrites.current--; if (alive.current && !pendingWrites.current) { setBusy(false); void refresh(); } });
  };
  return <Context.Provider value={{ feeds, count, loading, error, busy, refresh, more, ensure, read: id => change(id), readAll: async () => { await change(); } }}>{children}</Context.Provider>;
}
