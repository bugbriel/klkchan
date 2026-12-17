"use client";
import Link from "next/link";
import { useState } from "react";
import { mediaUrl, timeAgo, type Post } from "@/lib/api";
import VoteButtons from "./VoteButtons";
import Icon from "./Icon";

export function AuthorName({ a }: { a: Post["author"] }) {
  if (a.anonymous) return <span className="anonymous-author">{a.username} · Anónimo</span>;
  return <Link href={`/u/${a.username}`} className="font-bold hover:text-red">@{a.username}</Link>;
}

export default function PostCard({ post, full = false }: { post: Post; full?: boolean }) {
  const img = mediaUrl(post.image_url);
  const [shareStatus, setShareStatus] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  async function share() {
    const url = new URL(`/post/${post.id}`, window.location.origin).href;
    setShareStatus(""); setShareUrl("");
    if (navigator.share) {
      try { await navigator.share({ title: post.title, url }); return; }
      catch (error) { if (error instanceof Error && error.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); setShareStatus("Enlace copiado"); }
    catch { setShareUrl(url); setShareStatus("Copia el enlace para compartir esta publicación."); }
  }
  return (
    <article className={`post-card ${full ? "post-full" : ""}`}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
          <Link href={`/c/${post.community}`} className="font-semibold text-ink">c/{post.community}</Link>
          <AuthorName a={post.author} />
          <time dateTime={post.created_at}>· {timeAgo(post.created_at)}</time>
        </div>
        <h2 className="mt-1.5 text-lg font-extrabold leading-snug">
          {full ? post.title : <Link href={`/post/${post.id}`} className="hover:text-red">{post.title}</Link>}
        </h2>
        {post.url && (
          <a href={post.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 block truncate text-sm font-semibold text-blue underline">
            {post.url}
          </a>
        )}
        {post.body && (
          <p className={`mt-1.5 whitespace-pre-wrap break-words text-[15px] ${full ? "" : "line-clamp-4"}`}>{post.body}</p>
        )}
        {img && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt="Imagen de la publicación" className="post-image" loading="lazy" />
        )}
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          {post.tags.map((t) => (
            <Link key={t} href={`/tag/${t}`} className="font-semibold text-blue hover:underline">#{t}</Link>
          ))}
        </div>
        <div className="post-actions">
          <VoteButtons horizontal kind="posts" id={post.id} score={post.score} myVote={post.my_vote} />
          <Link href={`/post/${post.id}`} className="post-action"><Icon name="comment" /><span>{post.comment_count} comentarios</span></Link>
          <button onClick={share} className="post-action"><Icon name="share" />Compartir</button>
        </div>
        {shareStatus && <p role="status" className="mt-2 text-sm text-muted">{shareStatus}</p>}
        {shareUrl && <label className="mt-2 block text-sm">Enlace de la publicación<input className="field mt-1" readOnly value={shareUrl} onFocus={e => e.target.select()} /></label>}
      </div>
    </article>
  );
}
