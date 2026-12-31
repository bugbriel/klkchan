"use client";
import { useI18n } from "@/lib/i18n-client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { usePrefs } from "@/lib/prefs";
import Icon, { type IconName } from "./Icon";
import PostCard from "./PostCard";
import ServedAd from "./ServedAd";

type Sort = "hot" | "new" | "top";
const SORTS: { id: Sort; label: string; icon: IconName }[] = [
  { id: "new", label: "Recientes", icon: "clock" }, { id: "hot", label: "En tendencia", icon: "flame" }, { id: "top", label: "Más votados", icon: "trophy" },
];
const PAGE = 15;
export default function Feed({ path, defaultSort = "hot", empty, communityId, search = false }: { path: string; defaultSort?: Sort; empty?: React.ReactNode; communityId?: number; search?: boolean }) {
  const { user, ready } = useAuth();
  const { view, setView } = usePrefs();
  const { t } = useI18n();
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
  const shown = useRef(false);
  shown.current = !!posts?.length;
  useEffect(() => {
    const retryNetwork = () => {
      if (!shown.current) { setRetry(n => n + 1); return; }
      // Con publicaciones a la vista se refrescan sin borrarlas: ni se pierde lo cargado ni el sitio donde se iba.
      const current = generation.current;
      api<Post[]>(url(0)).then(fresh => {
        if (current !== generation.current) return;
        setPosts(previous => [...fresh, ...(previous ?? []).filter(p => !fresh.some(q => q.id === p.id))]);
      }).catch(() => {});
    };
    window.addEventListener("klk:retry-network", retryNetwork);
    return () => window.removeEventListener("klk:retry-network", retryNetwork);
  }, [url]);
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
  }, [url, ready, user?.id, retry]);
  // «Recientes» avanza desde la última publicación vista: si entran nuevas, no se repiten ni se saltan.
  function nextUrl(list: Post[]) {
    if (!search && sort === "new" && !path.startsWith("/users/")) {
      // En una comunidad las fijadas van aparte, así que no sirven de referencia.
      const ids = list.filter(p => !(communityId && p.pinned)).map(p => p.id);
      if (ids.length) return `${url(0)}&max_id=${Math.min(...ids)}`;
    }
    return url(list.length);
  }
  async function loadMore() {
    if (!posts || loadingMore) return;
    const current = generation.current;
    const controller = new AbortController();
    pageController.current = controller;
    setLoadingMore(true); setPageError(false);
    try {
      const r = await api<Post[]>(nextUrl(posts), { signal: controller.signal });
      if (current === generation.current && !controller.signal.aborted) {
        // Un ranking que cambia entre páginas puede repetir publicaciones.
        setPosts(previous => [...(previous ?? []), ...r.filter(p => !previous?.some(q => q.id === p.id))]); setMore(r.length === PAGE);
      }
    } catch { if (current === generation.current && !controller.signal.aborted) setPageError(true); }
    finally { if (current === generation.current) setLoadingMore(false); }
  }
  // Atajos estilo Reddit: j / k para moverse entre publicaciones.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key !== "j" && e.key !== "k") return;
      const cards = Array.from(document.querySelectorAll<HTMLElement>("main .post-card"));
      if (cards.length === 0) return;
      const current = cards.findIndex(c => c === document.activeElement || c.contains(document.activeElement));
      const next = Math.min(cards.length - 1, Math.max(0, current + (e.key === "j" ? 1 : -1)));
      cards[next].focus();
      cards[next].scrollIntoView({ block: "center", behavior: "smooth" });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return <div id="feed-start">
    <div className="feed-bar">
      {!search ? <div className="feed-tabs" role="group" aria-label={t("Orden de publicaciones")}>
        {SORTS.map(s => <button key={s.id} aria-pressed={sort === s.id} onClick={() => setSort(s.id)}><Icon name={s.icon} width={16} height={16} />{t(s.label)}</button>)}
      </div> : <span />}
      <div className="view-toggle" role="group" aria-label={t("Vista de publicaciones")}>
        <button aria-pressed={view === "card"} onClick={() => setView("card")} aria-label={t("Vista de tarjetas")} title={t("Tarjetas")}><Icon name="card" width={16} height={16} /></button>
        <button aria-pressed={view === "compact"} onClick={() => setView("compact")} aria-label={t("Vista compacta")} title={t("Compacta")}><Icon name="rows" width={16} height={16} /></button>
      </div>
    </div>
    {error && <div className="feed-state" role="alert"><p>{t("No pudimos cargar las publicaciones")}</p><button className="btn btn-white mt-3" onClick={() => setRetry(n => n + 1)}>{t("Reintentar")}</button></div>}
    {communityId && <ServedAd communityId={communityId} />}
    {posts === null && !error && <div role="status" aria-label={t("Cargando publicaciones")} className="space-y-4"><span className="sr-only">{t("Cargando publicaciones")}</span>{[0, 1, 2].map(i => <div key={i} className="h-28 animate-pulse rounded-2xl border border-line bg-white" />)}</div>}
    {posts?.length === 0 && <div className="feed-state" role="status">{empty ?? <p>{t("Aquí todavía no se ha hablado de nada. ¡Sé el primero!")}</p>}</div>}
    <div className="feed-list">{posts?.map(p => <PostCard key={p.id} post={p} onPinned={() => setRetry(n => n + 1)} />)}</div>
    {pageError && <p role="alert" className="mt-4 text-red">{t("No pudimos cargar más publicaciones. Inténtalo de nuevo.")}</p>}
    {more && <button onClick={loadMore} disabled={loadingMore} className="btn btn-white mx-auto mt-5 block">{t(loadingMore ? "Cargando…" : pageError ? "Reintentar más publicaciones" : "Ver más")}</button>}
    {posts && posts.length > 0 && !more && !loadingMore && !pageError && <div className="feed-state"><p>{t("Ya llegaste al final.")}</p><a href="#feed-start" className="btn btn-white mt-3">{t("Volver arriba")}</a></div>}
  </div>;
}
