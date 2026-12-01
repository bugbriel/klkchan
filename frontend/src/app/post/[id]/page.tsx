"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Comments, { CommentForm } from "@/components/Comments";
import PostCard from "@/components/PostCard";
import { api, type Comment, type Community, type Post } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  const { ready, user } = useAuth();
  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [allowAnon, setAllowAnon] = useState(false);
  const [missing, setMissing] = useState(false);

  const load = useCallback(async () => {
    try {
      const p = await api<Post>(`/posts/${id}`);
      setPost(p);
      setComments(await api<Comment[]>(`/posts/${id}/comments`));
      const c = await api<Community>(`/communities/${p.community}`);
      setAllowAnon(c.allow_anonymous);
    } catch { setMissing(true); }
  }, [id]);
  useEffect(() => { if (ready) load(); }, [ready, load, user]);

  async function report() {
    const reason = window.prompt("¿Por qué denuncias esta publicación?");
    if (!reason || reason.trim().length < 3) return;
    try { await api(`/posts/${id}/report`, { method: "POST", json: { reason } }); window.alert("Gracias, los moderadores la revisarán."); }
    catch (e) { window.alert((e as Error).message); }
  }

  if (missing) return <p className="font-bold">No encontramos esa publicación. <Link href="/" className="text-red underline">Volver al inicio</Link></p>;
  if (!post) return <div className="h-40 animate-pulse rounded-2xl border-2 border-line bg-white" />;

  return (
    <div className="space-y-6">
      <PostCard post={post} full />
      {user && <button onClick={report} className="text-sm font-bold text-muted hover:text-red">⚑ Denunciar publicación</button>}
      <section className="sticker rounded-2xl bg-white p-4">
        <h2 className="mb-3 font-display text-lg">💬 {post.comment_count} comentarios</h2>
        <CommentForm postId={post.id} allowAnon={allowAnon} onDone={load} />
      </section>
      <section><Comments comments={comments} postId={post.id} allowAnon={allowAnon} reload={load} /></section>
    </div>
  );
}
