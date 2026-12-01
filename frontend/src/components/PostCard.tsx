import Link from "next/link";
import { mediaUrl, timeAgo, type Post } from "@/lib/api";
import VoteButtons from "./VoteButtons";

export function AuthorName({ a }: { a: Post["author"] }) {
  if (a.anonymous) return <span className="rounded bg-ink px-1.5 py-0.5 text-xs font-black text-sun">🎭 {a.username}</span>;
  return <Link href={`/u/${a.username}`} className="font-bold hover:text-red">@{a.username}</Link>;
}

export default function PostCard({ post, full = false }: { post: Post; full?: boolean }) {
  const img = mediaUrl(post.image_url);
  return (
    <article className="sticker flex gap-3 rounded-2xl bg-white p-3 sm:p-4">
      <VoteButtons kind="posts" id={post.id} score={post.score} myVote={post.my_vote} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
          <Link href={`/c/${post.community}`} className="rounded-full bg-sun px-2 py-0.5 font-extrabold text-ink">c/{post.community}</Link>
          <AuthorName a={post.author} />
          <span>· {timeAgo(post.created_at)}</span>
        </div>
        <h2 className="mt-1.5 text-lg font-extrabold leading-snug">
          {full ? post.title : <Link href={`/post/${post.id}`} className="hover:text-red">{post.title}</Link>}
        </h2>
        {post.url && (
          <a href={post.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 block truncate text-sm font-semibold text-blue underline">
            🔗 {post.url}
          </a>
        )}
        {post.body && (
          <p className={`mt-1.5 whitespace-pre-wrap break-words text-[15px] ${full ? "" : "line-clamp-4"}`}>{post.body}</p>
        )}
        {img && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt="" className="mt-2 max-h-96 rounded-xl border-2 border-ink object-cover" />
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <Link href={`/post/${post.id}`} className="font-extrabold hover:text-red">💬 {post.comment_count} comentarios</Link>
          {post.tags.map((t) => (
            <Link key={t} href={`/tag/${t}`} className="font-semibold text-blue hover:underline">#{t}</Link>
          ))}
        </div>
      </div>
    </article>
  );
}
