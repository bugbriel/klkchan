"use client";
import Link from "next/link";
import { useState } from "react";
import { api, timeAgo, type Comment } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { AuthorName } from "./PostCard";
import VoteButtons from "./VoteButtons";

export function CommentForm({
  postId, parentId, allowAnon, onDone, autoFocus,
}: { postId: number; parentId?: number; allowAnon: boolean; onDone: () => void; autoFocus?: boolean }) {
  const { user } = useAuth();
  const [body, setBody] = useState("");
  const [anon, setAnon] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  if (!user) {
    return <p className="text-sm font-bold"><Link href="/login" className="text-red underline">Inicia sesión</Link> para comentar.</p>;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      await api(`/posts/${postId}/comments`, { method: "POST", json: { body, parent_id: parentId ?? null, is_anonymous: anon } });
      setBody(""); onDone();
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <textarea className="field" rows={parentId ? 2 : 3} required maxLength={10000} autoFocus={autoFocus}
        placeholder={parentId ? "Escribe tu respuesta…" : "¿Qué opinas? Aquí se habla de todo."} value={body} onChange={(e) => setBody(e.target.value)} />
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-red" disabled={busy || !body.trim()}>{parentId ? "Responder" : "Comentar"}</button>
        {allowAnon && (
          <label className="flex items-center gap-1.5 text-sm font-bold">
            <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} /> 🎭 En anónimo
          </label>
        )}
        {err && <span className="text-sm font-bold text-red" role="alert">{err}</span>}
      </div>
    </form>
  );
}

function Node({ c, postId, allowAnon, depth, reload }: { c: Comment; postId: number; allowAnon: boolean; depth: number; reload: () => void }) {
  const { user } = useAuth();
  const [replying, setReplying] = useState(false);
  const [reported, setReported] = useState(false);
  const deleted = c.body === "[eliminado]";

  async function report() {
    const reason = window.prompt("¿Por qué denuncias este comentario?");
    if (!reason || reason.trim().length < 3) return;
    try { await api(`/comments/${c.id}/report`, { method: "POST", json: { reason } }); setReported(true); }
    catch (e) { window.alert((e as Error).message); }
  }

  return (
    <li id={`comment-${c.id}`} data-deleted={deleted || undefined} tabIndex={-1}>
      <div className="flex gap-2">
        <VoteButtons kind="comments" id={c.id} score={c.score} myVote={c.my_vote} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <AuthorName a={c.author} /> <span>· {timeAgo(c.created_at)}</span>
          </div>
          <p className={`mt-0.5 whitespace-pre-wrap break-words ${deleted ? "italic text-muted" : ""}`}>{c.body}</p>
          {!deleted && (
            <div className="mt-1 flex gap-3 text-sm font-bold text-muted">
              <button onClick={() => setReplying(!replying)} className="hover:text-red">↩ Responder</button>
              {user && (reported ? <span>✔ Denunciado</span> : <button onClick={report} className="hover:text-red">⚑ Denunciar</button>)}
            </div>
          )}
          {replying && (
            <div className="mt-2">
              <CommentForm postId={postId} parentId={c.id} allowAnon={allowAnon} autoFocus onDone={() => { setReplying(false); reload(); }} />
            </div>
          )}
          {c.replies.length > 0 && (
            <ul className={`mt-3 space-y-3 border-l-2 border-line ${depth < 4 ? "pl-3" : "pl-1"}`}>
              {c.replies.map((r) => <Node key={r.id} c={r} postId={postId} allowAnon={allowAnon} depth={depth + 1} reload={reload} />)}
            </ul>
          )}
        </div>
      </div>
    </li>
  );
}

export default function Comments({ comments, postId, allowAnon, reload }: { comments: Comment[]; postId: number; allowAnon: boolean; reload: () => void }) {
  if (comments.length === 0) return <p className="font-bold text-muted">Nadie ha comentado todavía. ¡Rompe el hielo!</p>;
  return (
    <ul className="space-y-4">
      {comments.map((c) => <Node key={c.id} c={c} postId={postId} allowAnon={allowAnon} depth={0} reload={reload} />)}
    </ul>
  );
}
