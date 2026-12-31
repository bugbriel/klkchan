"use client";
import { useI18n } from "@/lib/i18n-client";
import { stripTrailingTags } from "@/lib/hashtags";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatTitle, plainTitle } from "@/lib/title";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { api, mediaUrl, timeAgo, type Post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { forgetPost, keepPreview, prefetchPost } from "@/lib/prefetch";
import { readingEnabled, watchPost } from "@/lib/reading";
import { usePrefs } from "@/lib/prefs";
import Markdown from "@/lib/markdown";
import VoteButtons from "./VoteButtons";
import Icon from "./Icon";
import EditForm from "./EditForm";
import AuthorAvatar from "./AuthorAvatar";
import { RoleBadge, VerifiedMark } from "./Badges";
import SpoilerCover from "./SpoilerCover";
import { postMedals } from "@/lib/medals";
import { useTranslated } from "@/lib/translate";
import TranslationToggle from "./TranslationToggle";
import ActionMenu from "./ActionMenu";

export function AuthorName({ a }: { a: Post["author"] }) {
  const { t } = useI18n();
  if (a.removed) return <span className="anonymous-author">{t("usuario eliminado")}</span>;
  if (a.anonymous) return <span className="anonymous-author">{a.username} · {t("Anónimo")}</span>;
  return (
    <span className="author-line">
      <Link href={`/u/${a.username}`} className="author-link font-bold hover:text-red"><AuthorAvatar name={a.username} url={a.avatar_url} />@{a.username}</Link>
      {a.is_verified && <VerifiedMark />}
      <RoleBadge kind={a.role} />
    </span>
  );
}

function domain(url: string | null) {
  if (!url) return null;
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return null; }
}

export default function PostCard({ post: initial, full = false, onPinned }: { post: Post; full?: boolean; onPinned?: () => void }) {
  const [post, setPost] = useState(initial);
  useEffect(() => setPost(initial), [initial]);
  const [editing, setEditing] = useState(false);
  const [removed, setRemoved] = useState(false);
  const { user } = useAuth();
  const { view } = usePrefs();
  const { t, tn, lang } = useI18n();
  const compact = view === "compact" && !full;
  const img = mediaUrl(post.image_url);
  const host = domain(post.url);
  const [saved, setSaved] = useState(!!post.saved);
  const [shareStatus, setShareStatus] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const router = useRouter();
  const translation = useTranslated("post", post.id, post.deleted ? "" : `${post.title}\n${post.body}`);
  const title = translation.text?.title ?? post.title;
  const body = translation.text?.body ?? post.body;

  const card = useRef<HTMLElement>(null);
  const hover = useRef<number | undefined>(undefined);
  const username = user?.username;
  useEffect(() => {
    if (username && card.current && readingEnabled(username)) return watchPost(card.current, post.id);
  }, [username, post.id]);
  useEffect(() => () => window.clearTimeout(hover.current), []);

  function warm(delay: number) {
    if (full) return;
    window.clearTimeout(hover.current);
    hover.current = window.setTimeout(() => { prefetchPost(post.id); router.prefetch(`/post/${post.id}`); }, delay);
  }
  // Votar o guardar deja vieja la copia precargada.
  function remember(e: MouseEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest("button")) forgetPost(post.id);
    else if (!full) keepPreview(post);
  }

  // En las listas, tocar cualquier parte libre de la tarjeta abre la publicación.
  function openPost(e: MouseEvent<HTMLElement>) {
    if (full || e.defaultPrevented || (e.target as HTMLElement).closest("a, button, input, textarea, label, form, .post-rail, .action-menu")) return;
    if (window.getSelection()?.toString()) return; // está seleccionando texto
    if (e.ctrlKey || e.metaKey) window.open(`/post/${post.id}`, "_blank", "noopener");
    else router.push(`/post/${post.id}`);
  }

  async function saveEdit(values: { title?: string; body: string; is_spoiler?: boolean }) {
    setPost(await api<Post>(`/posts/${post.id}`, { method: "PATCH", json: values }));
    forgetPost(post.id); setEditing(false);
  }

  async function remove() {
    const mine = post.is_mine;
    if (!window.confirm(t(mine ? "¿Eliminar tu publicación? No se puede deshacer." : "¿Quitar esta publicación como moderador?"))) return;
    try {
      await api(`/posts/${post.id}`, { method: "DELETE" });
      forgetPost(post.id);
      if (full) router.push(`/c/${post.community}`);
      else setRemoved(true);
    } catch (e) { setShareStatus((e as Error).message); }
  }

  async function share() {
    const url = new URL(`/post/${post.id}`, window.location.origin).href;
    setShareStatus(""); setShareUrl("");
    if (navigator.share) {
      try { await navigator.share({ title: plainTitle(post.title), url }); return; }
      catch (error) { if (error instanceof Error && error.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); setShareStatus(t("Enlace copiado")); }
    catch { setShareUrl(url); setShareStatus(t("Copia el enlace para compartir esta publicación.")); }
  }

  async function togglePin() {
    setShareStatus("");
    try {
      const updated = await api<Post>(`/posts/${post.id}/pin`, { method: post.pinned ? "DELETE" : "PUT" });
      setPost(updated); forgetPost(post.id);
      setShareStatus(t(updated.pinned ? "Publicación fijada en su comunidad" : "Publicación desfijada"));
      onPinned?.();
    } catch (e) { setShareStatus((e as Error).message); }
  }

  async function toggleSpoiler() {
    setShareStatus("");
    try {
      const updated = await api<Post>(`/posts/${post.id}/spoiler`, { method: post.is_spoiler ? "DELETE" : "PUT" });
      setPost(updated); forgetPost(post.id);
    } catch (e) { setShareStatus((e as Error).message); }
  }

  async function report() {
    const reason = window.prompt(t("¿Por qué denuncias esta publicación?"));
    if (!reason || reason.trim().length < 3) return;
    try { await api(`/posts/${post.id}/report`, { method: "POST", json: { reason } }); setShareStatus(t("Gracias, los moderadores la revisarán.")); }
    catch (e) { setShareStatus((e as Error).message); }
  }

  async function toggleSave() {
    if (!user) { window.location.href = "/login"; return; }
    const next = !saved;
    setSaved(next);
    try { await api(`/posts/${post.id}/save`, { method: next ? "PUT" : "DELETE" }); }
    catch { setSaved(!next); setShareStatus(t("No se pudo guardar la publicación")); }
  }

  const medals = post.deleted ? [] : postMedals(post.score, post.comment_count);

  if (removed) return <p className="panel text-sm text-muted" role="status">{t("Publicación eliminada.")}</p>;

  return (
    <article className={`post-card ${full ? "post-full" : ""} ${compact ? "post-compact" : ""}`} data-post-id={post.id} tabIndex={-1} onClick={openPost}
      ref={card} onClickCapture={remember} onPointerEnter={() => warm(80)} onPointerLeave={() => window.clearTimeout(hover.current)} onTouchStart={() => warm(0)}>
      <div className="post-rail">
        <VoteButtons kind="posts" id={post.id} score={post.score} myVote={post.my_vote} />
      </div>
      {compact && (
        <Link href={`/post/${post.id}`} className={`post-thumb ${post.is_spoiler ? "post-thumb-spoiler" : ""}`} aria-hidden="true" tabIndex={-1}>
          {img ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={img} alt="" loading="lazy" />
          ) : <Icon name={post.url ? "link" : "text"} width={24} height={24} />}
        </Link>
      )}
      <div className="min-w-0 flex-1">
        <div className="card-head">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <Link href={`/c/${post.community}`} className="community-chip">c/{post.community}</Link>
          <span aria-hidden="true">•</span>
          <span><span className="sr-only sm:not-sr-only">{t("Publicado por ")}</span><AuthorName a={post.author} /></span>
          <time dateTime={post.created_at}>· {timeAgo(post.created_at, lang)}</time>
          {post.edited && !post.deleted && <span>· {t("editado")}</span>}
          {post.is_spoiler && <span className="spoiler-badge"><Icon name="eyeOff" width={12} height={12} />Spoiler</span>}
          {post.pinned && <span className="pinned-badge"><Icon name="pin" width={12} height={12} />{t("Fijada")}</span>}
          </div>
          <ActionMenu label={t("Opciones de la publicación")} actions={[
            user && post.is_mine && !post.deleted && !editing && { label: t("Editar"), icon: "pencil", run: () => setEditing(true) },
            user && post.can_delete && !post.deleted && { label: t(post.is_spoiler ? "Quitar spoiler" : "Marcar spoiler"), icon: "eyeOff", run: toggleSpoiler },
            post.can_pin && { label: t(post.pinned ? "Desfijar" : "Fijar"), icon: "pin", run: togglePin },
            user && !post.is_mine && !post.deleted && { label: t("Denunciar"), icon: "flag", run: report },
            user && post.can_delete && !post.deleted && { label: t(post.is_mine ? "Eliminar" : "Quitar"), icon: "trash", run: remove, danger: true },
          ]} />
        </div>
        <h2 className="post-title">
          {full ? formatTitle(title) : <Link href={`/post/${post.id}`} className="hover:text-red">{formatTitle(title)}</Link>}
        </h2>
        <TranslationToggle state={translation} />
        {medals.length > 0 && (
          <ul className="post-medals" aria-label={t("Medallas de la publicación")}>
            {medals.map(m => (
              <li key={m.id} className={`medal medal-${m.id}`} title={t(m.about)}>
                <Icon name={m.id === "talk" ? "comment" : "trophy"} width={13} height={13} />{t(m.label)}
              </li>
            ))}
          </ul>
        )}
        {post.tags.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {post.tags.map((tag) => <Link key={tag} href={`/tag/${tag}`} className="flair">#{tag}</Link>)}
          </div>
        )}
        {editing && <EditForm title={post.title} body={post.body} spoiler={!!post.is_spoiler} onSave={saveEdit} onCancel={() => setEditing(false)} />}
        <SpoilerCover key={post.id} active={!!post.is_spoiler && !!(post.url || (!compact && (post.body || img)))}>
          {post.url && (
            <a href={post.url} target="_blank" rel="noopener noreferrer nofollow" className="link-preview">
              <Icon name="link" width={16} height={16} />
              <span className="truncate">{host ?? post.url}</span>
              {!compact && <span className="link-full truncate">{post.url}</span>}
            </a>
          )}
          {!editing && !compact && post.body && (
            full
              ? <Markdown text={stripTrailingTags(body)} className="post-body" />
              : <div className="post-body post-preview"><Markdown text={stripTrailingTags(body)} /></div>
          )}
          {!compact && img && (full ? (
            <a href={img} target="_blank" rel="noopener noreferrer" aria-label={t("Ver la imagen completa")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img} alt={t("Imagen de la publicación")} className="post-image" />
            </a>
          ) : (
            <Link href={`/post/${post.id}`} className="block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img} alt={t("Abrir publicación: {title}", { title: plainTitle(post.title) })} className="post-image" loading="lazy" />
            </Link>
          ))}
        </SpoilerCover>
        <div className="post-actions">
          <Link href={`/post/${post.id}`} className="post-action"><Icon name="comment" /><span>{tn(post.comment_count, "comentario", "comentarios")}</span></Link>
          <button onClick={share} className="post-action"><Icon name="share" />{t("Compartir")}</button>
          <button onClick={toggleSave} className="post-action" aria-pressed={saved}><Icon name="bookmark" fill={saved ? "currentColor" : "none"} />{t(saved ? "Guardado" : "Guardar")}</button>
        </div>
        {shareStatus && <p role="status" className="mt-2 text-sm text-muted">{shareStatus}</p>}
        {shareUrl && <label className="mt-2 block text-sm">{t("Enlace de la publicación")}<input className="field mt-1" readOnly value={shareUrl} onFocus={e => e.target.select()} /></label>}
      </div>
    </article>
  );
}
