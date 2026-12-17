"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import PostCard from "./PostCard";
import ServedAd from "./ServedAd";

type Sort = "hot" | "new" | "top";
const SORTS: { id: Sort; label: string }[] = [
  { id: "new", label: "Recientes" }, { id: "hot", label: "En tendencia" }, { id: "top", label: "Más votados" },
];
const PAGE = 15;
export default function Feed({ path, defaultSort = "hot", empty, communityId, search = false }: { path: string; defaultSort?: Sort; empty?: React.ReactNode; communityId?: number; search?: boolean }) {
  const { user, ready } = useAuth();
  const [sort, setSort] = useState<Sort>(defaultSort);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState(false);
  const [pageError, setPageError] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [retry, setRetry] = useState(0);
  const generation = useRef(0);
  const pageController = useRef<AbortController | null>(null);
  const url = useCallback((offset: number) => `${path}${path.includes("?") ? "&" : "?"}${search ? "" : `sort=${sort}&`}limit=${PAGE}&offset=${offset}`, [path, sort, search]);
  useEffect(() => {
    if (!ready) return;
    const current = ++generation.current;
    const controller = new AbortController();
    pageController.current?.abort();
    setPosts(null); setError(false); setMore(false); setPageError(false); setLoadingMore(false);
    api<Post[]>(url(0), { signal: controller.signal }).then(r => {
      if (current !== generation.current || controller.signal.aborted) return;
      setPosts(r); setMore(r.length === PAGE);
    }).catch(() => { if (!controller.signal.aborted && current === generation.current) setError(true); });
    return () => { controller.abort(); pageController.current?.abort(); generation.current++; };
  }, [url, ready, user, retry]);
  async function loadMore() {
    if (!posts || loadingMore) return;
    const current = generation.current;
    const controller = new AbortController();
    pageController.current = controller;
    setLoadingMore(true); setPageError(false);
    try {
      const r = await api<Post[]>(url(posts.length), { signal: controller.signal });
      if (current === generation.current && !controller.signal.aborted) {
        setPosts(previous => [...(previous ?? []), ...r]); setMore(r.length === PAGE);
      }
    } catch { if (current === generation.current && !controller.signal.aborted) setPageError(true); }
    finally { if (current === generation.current) setLoadingMore(false); }
  }
  return <div>
    {!search && <div className="feed-tabs" role="group" aria-label="Orden de publicaciones">
      {SORTS.map(s => <button key={s.id} aria-pressed={sort === s.id} onClick={() => setSort(s.id)}>{s.label}</button>)}
    </div>}
    {error && <div className="feed-state" role="alert"><p>No pudimos cargar las publicaciones</p><button className="btn btn-white mt-3" onClick={() => setRetry(n => n + 1)}>Reintentar</button></div>}
    {communityId && <ServedAd communityId={communityId} />}
    {posts === null && !error && <div role="status" aria-label="Cargando publicaciones" className="space-y-4"><span className="sr-only">Cargando publicaciones</span>{[0, 1, 2].map(i => <div key={i} className="h-28 animate-pulse rounded-2xl border border-line bg-white" />)}</div>}
    {posts?.length === 0 && <div className="feed-state" role="status">{empty ?? <p>Aquí todavía no se ha hablado de nada. ¡Sé el primero!</p>}</div>}
    <div className="space-y-4">{posts?.map(p => <PostCard key={p.id} post={p} />)}</div>
    {pageError && <p role="alert" className="mt-4 text-red">No pudimos cargar más publicaciones. Inténtalo de nuevo.</p>}
    {more && <button onClick={loadMore} disabled={loadingMore} className="btn btn-white mx-auto mt-5 block">{loadingMore ? "Cargando…" : pageError ? "Reintentar más publicaciones" : "Ver más"}</button>}
  </div>;
}
