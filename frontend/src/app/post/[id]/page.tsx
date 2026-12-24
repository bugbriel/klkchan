"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import AuthorCard from "@/components/AuthorCard";
import Comments, { CommentForm } from "@/components/Comments";
import PostCard from "@/components/PostCard";
import { api, type Comment, type Community, type Post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getPreview, takePost } from "@/lib/prefetch";
import Icon from "@/components/Icon";

export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  const { ready, user } = useAuth();
  const { t, tn } = useI18n();
  const [post, setPost] = useState<Post | null>(() => getPreview(Number(id)));
  const [comments, setComments] = useState<Comment[]>([]);
  const [allowAnon, setAllowAnon] = useState(false);
  const [missing, setMissing] = useState(false);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [commentNotice, setCommentNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const early = await takePost(Number(id));
      const p = early?.[0] ?? await api<Post>(`/posts/${id}`);
      setPost(p);
      setComments(early?.[1] ?? await api<Comment[]>(`/posts/${id}/comments`));
      setCommentsLoaded(true);
      const c = await api<Community>(`/communities/${p.community}`);
      setAllowAnon(c.allow_anonymous);
    } catch { setMissing(true); }
  }, [id]);
  useEffect(() => { if (ready) load(); }, [ready, load, user?.id]);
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

  async function report() {
    const reason = window.prompt(t("¿Por qué denuncias esta publicación?"));
    if (!reason || reason.trim().length < 3) return;
    try { await api(`/posts/${id}/report`, { method: "POST", json: { reason } }); window.alert(t("Gracias, los moderadores la revisarán.")); }
    catch (e) { window.alert((e as Error).message); }
  }

  if (missing) return <p className="font-bold">{t("No encontramos esa publicación.")} <Link href="/" className="text-red underline">{t("Volver al inicio")}</Link></p>;
  if (!post) return <div className="h-40 animate-pulse rounded-2xl border-2 border-line bg-white" />;

  return (
    <div className="space-y-6">
      {commentNotice && <p role="status" className="font-bold">{t(commentNotice)}</p>}
      <PostCard key={`${post.id}-${post.score}-${post.my_vote}-${post.saved}-${post.comment_count}`} post={post} full />
      {user && !post.deleted && !post.is_mine && <button onClick={report} className="post-action"><Icon name="flag" />{t("Denunciar publicación")}</button>}
      <section className="panel">
        <h2 className="mb-3 text-base font-bold">{tn(post.comment_count, "comentario", "comentarios")}</h2>
        {post.deleted ? <p className="text-sm text-muted">{t("Esta publicación fue eliminada y ya no admite comentarios.")}</p>
          : <CommentForm postId={post.id} allowAnon={allowAnon} onDone={load} />}
      </section>
      <section className="panel"><Comments comments={comments} postId={post.id} allowAnon={allowAnon} reload={load} op={post.author.username} /></section>
      {!post.deleted && !post.author.anonymous && <AuthorCard username={post.author.username} />}
    </div>
  );
}
