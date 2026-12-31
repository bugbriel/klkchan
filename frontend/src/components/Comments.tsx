"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import { api, mediaUrl, timeAgo, type Comment } from "@/lib/api";
import { pastedImage, uploadImage } from "@/lib/upload";
import { useAuth } from "@/lib/auth";
import { AuthorName } from "./PostCard";
import VoteButtons from "./VoteButtons";
import Markdown from "@/lib/markdown";
import Icon from "./Icon";
import EditForm from "./EditForm";
import TextEditor from "./TextEditor";
import SpoilerCover from "./SpoilerCover";
import ActionMenu from "./ActionMenu";
import { useTranslated } from "@/lib/translate";
import TranslationToggle from "./TranslationToggle";
import type { CommentSort } from "@/lib/prefetch";

export function CommentForm({
  postId, parentId, allowAnon, onDone, autoFocus,
}: { postId: number; parentId?: number; allowAnon: boolean; onDone: (created: number) => void; autoFocus?: boolean }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [body, setBody] = useState("");
  const [anon, setAnon] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [imageSpoiler, setImageSpoiler] = useState(false);
  const [uploading, setUploading] = useState(false);

  async function attach(file: File) {
    setErr(""); setUploading(true);
    try { setImage(await uploadImage(file)); }
    catch (e) { setErr((e as Error).message); }
    setUploading(false);
  }

  if (!user) {
    return <p className="text-sm font-bold"><Link href={`/login?next=${encodeURIComponent(`/post/${postId}`)}`} className="text-red underline">{t("Inicia sesión")}</Link> {t("para comentar.")}</p>;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      const created = await api<Comment>(`/posts/${postId}/comments`, { method: "POST", json: { body, parent_id: parentId ?? null, is_anonymous: anon, image_url: image, image_spoiler: !!image && imageSpoiler } });
      setBody(""); setImage(null); setImageSpoiler(false); onDone(created.id);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  return (
    <form id={parentId ? undefined : `comment-form-${postId}`} onSubmit={submit} className="space-y-2" onPasteCapture={e => {
      const file = pastedImage(e);
      if (!file) return;
      e.preventDefault(); e.stopPropagation();
      void attach(file);
    }}>
      <TextEditor label={t(parentId ? "Respuesta" : "Comentario")} hideLabel rows={parentId ? 2 : 3} maxLength={10000} autoFocus={autoFocus}
        placeholder={t(parentId ? "Escribe tu respuesta…" : "¿Qué opinas?")} value={body} onChange={setBody} />
      {image && (
        <div className="attached-image">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={mediaUrl(image) ?? ""} alt={t("Imagen adjunta")} />
          <label className="tag-chip"><input type="checkbox" checked={imageSpoiler} onChange={e => setImageSpoiler(e.target.checked)} /><Icon name="eyeOff" width={16} height={16} />{t("Imagen con spoiler")}</label>
          <button type="button" className="text-sm font-bold underline" onClick={() => { setImage(null); setImageSpoiler(false); }}>{t("Quitar imagen")}</button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-red" disabled={busy || uploading || (!body.trim() && !image)}>{t(parentId ? "Responder" : "Comentar")}</button>
        <label className="attach-button" title={t("También puedes pegar una imagen con Ctrl+V")}>
          <Icon name="image" width={18} height={18} />{t(uploading ? "Subiendo…" : "Imagen")}
          <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="sr-only" disabled={uploading}
            onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void attach(file); }} />
        </label>
        {allowAnon && (
          <label className="flex items-center gap-1.5 text-sm font-bold">
            <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} /> <Icon name="mask" width={18} height={18} /> {t("En anónimo")}
          </label>
        )}
        {err && <span className="text-sm font-bold text-red" role="alert">{t(err)}</span>}
      </div>
    </form>
  );
}

function countReplies(c: Comment): number {
  return c.replies.reduce((n, r) => n + (r.deleted ? 0 : 1) + countReplies(r), 0);
}

function Node({ c, postId, allowAnon, depth, reload, op, readOnly, onCreated }: { onCreated: (id: number) => void; c: Comment; postId: number; allowAnon: boolean; depth: number; reload: () => void; op?: string; readOnly?: boolean }) {
  const { user } = useAuth();
  const { t, tn, lang } = useI18n();
  const [collapsed, setCollapsed] = useState(false);
  const [replying, setReplying] = useState(false);
  const [reported, setReported] = useState(false);
  const deleted = c.deleted ?? c.body === "[eliminado]";
  const translation = useTranslated("comment", c.id, deleted ? "" : c.body);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");

  async function saveEdit({ body }: { body: string }) {
    await api(`/comments/${c.id}`, { method: "PATCH", json: { body } });
    setEditing(false); reload();
  }

  async function remove() {
    if (!window.confirm(t(c.is_mine ? "¿Eliminar tu comentario? No se puede deshacer." : "¿Quitar este comentario como moderador?"))) return;
    setError("");
    try { await api(`/comments/${c.id}`, { method: "DELETE" }); reload(); }
    catch (e) { setError((e as Error).message); }
  }

  async function report() {
    const reason = window.prompt(t("¿Por qué denuncias este comentario?"));
    if (!reason || reason.trim().length < 3) return;
    try { await api(`/comments/${c.id}/report`, { method: "POST", json: { reason } }); setReported(true); }
    catch (e) { window.alert((e as Error).message); }
  }

  return (
    <li id={`comment-${c.id}`} data-deleted={deleted || undefined} tabIndex={-1}>
      <div className="flex gap-2">
        <div className="comment-gutter">
          <button className="collapse-btn" aria-expanded={!collapsed} aria-label={t(collapsed ? "Expandir comentario" : "Contraer comentario")} onClick={() => setCollapsed(!collapsed)}>
            <Icon name={collapsed ? "plus" : "minus"} width={14} height={14} />
          </button>
          {!collapsed && <button className="thread-line" aria-label={t("Contraer hilo")} tabIndex={-1} onClick={() => setCollapsed(true)} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="card-head">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm text-muted">
            {deleted ? <span>{t("[eliminado]")}</span> : <AuthorName a={c.author} />}
            {!deleted && op && c.author.username === op && <span className="op-badge" title={t("Autor de la publicación")}>OP</span>}
            <span>· {timeAgo(c.created_at, lang)}</span>
            {c.edited && !deleted && <span>· {t("editado")}</span>}
            {collapsed && <span>· {countReplies(c) > 0 ? tn(countReplies(c), "respuesta oculta", "respuestas ocultas") : t("contraído")}</span>}
            </div>
            {!deleted && !collapsed && <ActionMenu label={t("Opciones del comentario")} actions={[
              user && c.is_mine && !editing && !readOnly && { label: t("Editar"), icon: "pencil", run: () => setEditing(true) },
              user && !c.is_mine && !reported && { label: t("Denunciar"), icon: "flag", run: report },
              user && c.can_delete && { label: t(c.is_mine ? "Eliminar" : "Quitar"), icon: "trash", run: remove, danger: true },
            ]} />}
          </div>
          {!collapsed && (<>
          {deleted ? <p className="mt-0.5 italic text-muted">{t(c.body)}</p>
            : editing ? <EditForm body={c.body} bodyRequired onSave={saveEdit} onCancel={() => setEditing(false)} />
            : <><Markdown text={translation.text?.body ?? c.body} className="mt-0.5" /><TranslationToggle state={translation} /></>}
          {!deleted && c.image_url && (
            <SpoilerCover active={!!c.image_spoiler}>
              <a href={mediaUrl(c.image_url) ?? ""} target="_blank" rel="noopener noreferrer" aria-label={t("Ver la imagen completa")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={mediaUrl(c.image_url) ?? ""} alt={t("Imagen del comentario")} className="comment-image" loading="lazy" />
              </a>
            </SpoilerCover>
          )}
          {!deleted && (
            <div className="comment-actions">
              <VoteButtons horizontal kind="comments" id={c.id} score={c.score} myVote={c.my_vote} />
              {!readOnly && <button onClick={() => setReplying(!replying)} className="comment-action"><Icon name="reply" width={16} height={16} />{t("Responder")}</button>}
              {reported && <span className="comment-action"><Icon name="check" width={16} height={16} />{t("Denunciado")}</span>}
              {error && <span role="alert" className="font-bold text-red">{error}</span>}
            </div>
          )}
          {replying && !readOnly && (
            <div className="mt-2">
              <CommentForm postId={postId} parentId={c.id} allowAnon={allowAnon} autoFocus onDone={created => { setReplying(false); onCreated(created); reload(); }} />
            </div>
          )}
          {c.replies.length > 0 && (
            <ul className={`mt-3 space-y-3 ${depth < 5 ? "" : "comment-deep"}`}>
                {c.replies.map((r) => <Node key={r.id} c={r} postId={postId} allowAnon={allowAnon} depth={depth + 1} reload={reload} op={op} readOnly={readOnly} onCreated={onCreated} />)}
            </ul>
          )}
          </>)}
        </div>
      </div>
    </li>
  );
}

const CSORTS: { id: CommentSort; label: string }[] = [
  { id: "best", label: "Mejores" }, { id: "new", label: "Más nuevos" }, { id: "old", label: "Más antiguos" },
];
function sortTree(list: Comment[], mode: CommentSort): Comment[] {
  const t = (c: Comment) => new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(c.created_at) ? c.created_at : c.created_at + "Z").getTime();
  const cmp = mode === "best" ? (a: Comment, b: Comment) => b.score - a.score || t(a) - t(b)
    : mode === "new" ? (a: Comment, b: Comment) => t(b) - t(a) : (a: Comment, b: Comment) => t(a) - t(b);
  return [...list].sort(cmp).map((c) => ({ ...c, replies: sortTree(c.replies, mode) }));
}

export default function Comments({ comments, postId, allowAnon, reload, op, readOnly, sort: mode, onSort, onCreated, onExpand }: { onExpand: (root: number) => void; sort: CommentSort; onSort: (sort: CommentSort) => void; onCreated: (id: number) => void; comments: Comment[]; postId: number; allowAnon: boolean; reload: () => void; op?: string; readOnly?: boolean }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const sorted = useMemo(() => sortTree(comments, mode), [comments, mode]);
  const focusComposer = () => {
    const focus = () => {
      const form = document.getElementById(`comment-form-${postId}`);
      const editor = form?.querySelector<HTMLElement>('[role="textbox"]');
      if (!editor) return false;
      editor.focus();
      if (document.activeElement !== editor) return false;
      editor.scrollIntoView({ block: "center" });
      return true;
    };
    // Esperar a que termine el clic evita que el navegador devuelva el foco al enlace.
    requestAnimationFrame(() => {
      if (focus()) return;
      const observer = new MutationObserver(() => { if (focus()) observer.disconnect(); });
      observer.observe(document.querySelector("main") ?? document.body, { childList: true, subtree: true, attributes: true });
      window.setTimeout(() => observer.disconnect(), 10000);
    });
  };
  if (comments.length === 0) return <div><p className="font-bold text-muted">{t("Nadie ha comentado todavía. ¡Rompe el hielo!")}</p>
    {!readOnly && (user
      ? <a href={`#comment-form-${postId}`} className="btn btn-white mt-3" onClick={event => { event.preventDefault(); focusComposer(); }}>{t("Escribir un comentario")}</a>
      : <Link href={`/login?next=${encodeURIComponent(`/post/${postId}`)}`} className="btn btn-white mt-3">{t("Escribir un comentario")}</Link>)}
  </div>;
  return (
    <div>
      <label className="comment-sort">{t("Ordenar por")}
        <select value={mode} onChange={(e) => onSort(e.target.value as CommentSort)}>
          {CSORTS.map((o) => <option key={o.id} value={o.id}>{t(o.label)}</option>)}
        </select>
      </label>
      <ul className="space-y-4">
        {sorted.map((c) => <Fragment key={c.id}>
          <Node c={c} postId={postId} allowAnon={allowAnon} depth={0} reload={reload} op={op} readOnly={readOnly} onCreated={onCreated} />
          {!!c.hidden_replies && <li className="!mt-2 pl-7"><button type="button" className="comment-action" onClick={() => onExpand(c.id)}>
            <Icon name="plus" width={16} height={16} />{t("Ver más respuestas")} ({c.hidden_replies})
          </button></li>}
        </Fragment>)}
      </ul>
    </div>
  );
}
