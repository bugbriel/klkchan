"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import AuthorCard from "@/components/AuthorCard";
import Comments, { CommentForm } from "@/components/Comments";
import PostCard from "@/components/PostCard";
import { api, ApiError, type Comment, type Community, type Post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getPreview, takePost } from "@/lib/prefetch";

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

  const load = useCallback(async () => {
    setMissing(false); setLoadError(false);
    let postFetched = false;
    try {
      const early = await takePost(Number(id));
      const p = early?.[0] ?? await api<Post>(`/posts/${id}`);
      postFetched = true;
      setPost(p);
      setComments(early?.[1] ?? await api<Comment[]>(`/posts/${id}/comments`));
      const c = await api<Community>(`/communities/${p.community}`);
      setAllowAnon(c.allow_anonymous);
      setCommentsClosed(!!c.archived);
      setCommentsLoaded(true);
    } catch (error) { if (error instanceof ApiError && error.status === 404 && !postFetched) setMissing(true); else setLoadError(true); }
  }, [id]);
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
    if (!target || target.dataset.deleted) { setCommentNotice("El comentario ya no está disponible."); return; }
    target.scrollIntoView({ block: "center" });
    target.focus({ preventScroll: true });
    target.classList.add("notification-target");
    const timer = setTimeout(() => target.classList.remove("notification-target"), 4000);
    return () => { clearTimeout(timer); target.classList.remove("notification-target"); };
  }, [commentsLoaded, comments]);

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
          : <CommentForm postId={post.id} allowAnon={allowAnon} onDone={load} />}
      </section>
      {commentsLoaded && (!commentsClosed || comments.length > 0) && <section className="panel"><Comments comments={comments} postId={post.id} allowAnon={allowAnon} reload={load} op={post.author.username} readOnly={!!commentsClosed || !!post.deleted} /></section>}
      {!post.deleted && !post.author.anonymous && <AuthorCard username={post.author.username} />}
    </div>
  );
}
