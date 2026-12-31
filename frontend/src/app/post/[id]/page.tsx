"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import AuthorCard from "@/components/AuthorCard";
import Comments, { CommentForm } from "@/components/Comments";
import PostCard from "@/components/PostCard";
import { api, ApiError, type Comment, type Community, type Post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { commentsPath, getPreview, takePost, THREADS, type CommentSort } from "@/lib/prefetch";

export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  const { ready, user } = useAuth();
  const { t, tn } = useI18n();
  const [post, setPost] = useState<Post | null>(() => getPreview(Number(id)));
  const [comments, setComments] = useState<Comment[]>([]);
  const [allowAnon, setAllowAnon] = useState(false);
  const [commentsClosed, setCommentsClosed] = useState<boolean | null>(null);
  const [missing, setMissing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [commentNotice, setCommentNotice] = useState("");
  const [sort, setSort] = useState<CommentSort>("best");
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  // En referencias: recargar tras comentar o borrar no debe perder lo que ya se había abierto.
  const view = useRef({ post: id, sort: "best" as CommentSort, pages: 1, focus: [] as number[], full: [] as number[], request: 0 });
  if (view.current.post !== id) view.current = { post: id, sort: view.current.sort, pages: 1, focus: [], full: [], request: view.current.request + 1 };

  const addFocus = (comment: number) => {
    const v = view.current;
    v.focus = [...v.focus.filter(n => n !== comment), comment].slice(-20);
  };
  const loadComments = useCallback(async (early?: Comment[]) => {
    const v = view.current;
    const request = ++v.request;
    const limit = Math.min(v.pages * THREADS, 500);
    const list = early ?? await api<Comment[]>(commentsPath(id, v.sort, limit, 0, v.focus, v.full));
    if (view.current !== v || request !== v.request) return;
    setComments(list); setMore(list.length >= limit);
  }, [id]);

  const load = useCallback(async () => {
    setMissing(false); setLoadError(false);
    let postFetched = false;
    try {
      const early = await takePost(Number(id));
      const p = early?.[0] ?? await api<Post>(`/posts/${id}`);
      postFetched = true;
      setPost(p);
      const linked = /^#comment-(\d+)$/.exec(window.location.hash);
      if (linked) addFocus(Number(linked[1]));
      const v = view.current;
      // Lo precargado solo sirve para la primera página, con el orden de siempre.
      await loadComments(!linked && !v.focus.length && !v.full.length && v.pages === 1 && v.sort === "best" ? early?.[1] : undefined);
      const c = await api<Community>(`/communities/${p.community}`);
      setAllowAnon(c.allow_anonymous);
      setCommentsClosed(!!c.archived);
      setCommentsLoaded(true);
    } catch (error) { if (error instanceof ApiError && error.status === 404 && !postFetched) setMissing(true); else setLoadError(true); }
  }, [id, loadComments]);
  async function loadMore() {
    const v = view.current;
    const request = ++v.request;
    setLoadingMore(true);
    try {
      const next = await api<Comment[]>(commentsPath(id, v.sort, THREADS, v.pages * THREADS, [], v.full));
      if (view.current === v && request === v.request) {
        v.pages += 1;
        setComments(previous => [...previous, ...next.filter(c => !previous.some(p => p.id === c.id))]);
        setMore(next.length >= THREADS); setCommentNotice("");
      }
    } catch { setCommentNotice("No pudimos cargar más comentarios. Inténtalo de nuevo."); }
    setLoadingMore(false);
  }
  function expandThread(root: number) {
    const v = view.current;
    v.full = [...v.full.filter(n => n !== root), root].slice(-20);
    setCommentNotice("");
    loadComments().catch(() => setCommentNotice("No pudimos cargar más comentarios. Inténtalo de nuevo."));
  }
  function changeSort(value: CommentSort) {
    setSort(value);
    view.current.sort = value; view.current.pages = 1;
    loadComments().catch(() => setLoadError(true));
  }
  useEffect(() => { if (ready) load(); }, [ready, load, user?.id]);
  useEffect(() => {
    if (!ready) return;
    window.addEventListener("klk:retry-network", load);
    return () => window.removeEventListener("klk:retry-network", load);
  }, [ready, load]);
  useEffect(() => {
    if (!commentsLoaded) return;
    const hash = window.location.hash;
    if (!/^#comment-\d+$/.test(hash)) return;
    const target = document.getElementById(hash.slice(1));
    const wanted = Number(hash.slice("#comment-".length));
    // Puede estar en un hilo que aún no se ha pedido.
    if (!target && !view.current.focus.includes(wanted)) { addFocus(wanted); loadComments().catch(() => {}); return; }
    if (!target || target.dataset.deleted) { setCommentNotice("El comentario ya no está disponible."); return; }
    target.scrollIntoView({ block: "center" });
    target.focus({ preventScroll: true });
    target.classList.add("notification-target");
    const timer = setTimeout(() => target.classList.remove("notification-target"), 4000);
    return () => { clearTimeout(timer); target.classList.remove("notification-target"); };
  }, [commentsLoaded, comments, loadComments]);

  if (missing) return <p className="font-bold">{t("No encontramos esa publicación.")} <Link href="/" className="text-red underline">{t("Volver al inicio")}</Link></p>;
  if (!post) return loadError ? <div role="alert"><p>{t("No pudimos cargar esta publicación. Inténtalo de nuevo.")}</p><button className="btn btn-white mt-2" onClick={load}>{t("Reintentar")}</button></div> : <div role="status" aria-label={t("Cargando publicación")} className="h-40 animate-pulse rounded-2xl border-2 border-line bg-white" />;

  return (
    <div className="space-y-6">
      {commentNotice && <p role="status" className="font-bold">{t(commentNotice)}</p>}
      {loadError && <div role="alert"><p>{t("No pudimos cargar esta publicación. Inténtalo de nuevo.")}</p><button className="btn btn-white mt-2" onClick={load}>{t("Reintentar")}</button></div>}
      <PostCard key={`${post.id}-${post.score}-${post.my_vote}-${post.saved}-${post.comment_count}`} post={post} full />
      <section className="panel">
        <h2 className="mb-3 text-base font-bold">{tn(post.comment_count, "comentario", "comentarios")}</h2>
        {post.deleted ? <p className="text-sm text-muted">{t("Esta publicación fue eliminada y ya no admite comentarios.")}</p>
          : commentsClosed === null ? <p role="status">{t("Cargando comentarios…")}</p>
          : commentsClosed ? <p className="text-sm text-muted">{t("Esta comunidad está archivada: puedes leerla, pero ya no admite publicaciones ni comentarios.")}</p>
          : <CommentForm postId={post.id} allowAnon={allowAnon} onDone={created => { addFocus(created); load(); }} />}
      </section>
      {commentsLoaded && (!commentsClosed || comments.length > 0) && <section className="panel"><Comments comments={comments} postId={post.id} allowAnon={allowAnon} reload={load} op={post.author.username} readOnly={!!commentsClosed || !!post.deleted}
        sort={sort} onSort={changeSort} onCreated={addFocus} onExpand={expandThread} />
        {more && <button type="button" onClick={loadMore} disabled={loadingMore} className="btn btn-white mx-auto mt-4 block">{t(loadingMore ? "Cargando…" : "Ver más comentarios")}</button>}
      </section>}
      {!post.deleted && !post.author.anonymous && <AuthorCard username={post.author.username} />}
    </div>
  );
}
