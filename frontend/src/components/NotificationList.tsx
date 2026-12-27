"use client";
import { useI18n } from "@/lib/i18n-client";
import { useRouter } from "next/navigation";
import { timeAgo, type Notification } from "@/lib/api";
import { useNotifications } from "@/lib/notifications";

export function NotificationList({ items, close }: { items: Notification[]; close?: () => void }) {
  const { read, busy } = useNotifications();
  const router = useRouter();
  const { t, lang } = useI18n();
  async function open(n: Notification) {
    if (!n.read && !await read(n.id)) return;
    close?.();
    router.push(`/post/${n.post_id}${n.comment_id ? `#comment-${n.comment_id}` : ""}`);
  }
  return <ul className="space-y-2">{items.map(n => <li key={n.id} className={`notice ${n.read ? "" : "notice-unread"}`}>
    <button className="w-full text-left" onClick={() => void open(n)} disabled={busy}>
      <span className="block font-bold">{!n.read && <span className="notice-dot"><span className="sr-only">{t("No leída: ")}</span></span>}{t(n.kind === "reply" ? "Respondieron tu comentario" : n.kind === "mention" ? "Te mencionaron" : "Comentaron tu publicación")}</span>
      {n.post_title && <span className="block truncate text-sm">{t("en «{title}»", { title: n.post_title })}</span>}
      {n.excerpt && <span className="line-clamp-2 break-words text-sm text-muted">{n.excerpt === "[imagen]" || n.excerpt === "[eliminado]" ? t(n.excerpt) : n.excerpt}</span>}
      <span className="block text-xs text-muted">{timeAgo(n.created_at, lang)}</span>
    </button>
    {!n.read && <button className="notice-read" disabled={busy} onClick={() => void read(n.id)}>{t("Marcar como leída")}</button>}
  </li>)}</ul>;
}

export function NotificationControls({ filter, setFilter }: { filter: boolean; setFilter: (value: boolean) => void }) {
  const { count, busy, readAll } = useNotifications();
  const { t } = useI18n();
  return <div className="my-3 flex flex-wrap items-center gap-2">
    <div className="flex gap-2" role="group" aria-label={t("Filtrar notificaciones")}>
      <button type="button" className="chip" aria-pressed={!filter} onClick={() => setFilter(false)}>{t("Todas")}</button>
      <button type="button" className="chip" aria-pressed={filter} onClick={() => setFilter(true)}>{t("No leídas")}</button>
    </div>
    <button type="button" className="notice-read ml-auto" disabled={busy || count === 0} onClick={() => void readAll()}>{t("Marcar todas como leídas")}</button>
  </div>;
}
