"use client";
import { useRouter } from "next/navigation";
import { timeAgo, type Notification } from "@/lib/api";
import { useNotifications } from "@/lib/notifications";

export function NotificationList({ items, close }: { items: Notification[]; close?: () => void }) {
  const { read, busy } = useNotifications();
  const router = useRouter();
  async function open(n: Notification) {
    if (!n.read && !await read(n.id)) return;
    close?.();
    router.push(`/post/${n.post_id}${n.comment_id ? `#comment-${n.comment_id}` : ""}`);
  }
  return <ul className="space-y-2">{items.map(n => <li key={n.id} className={`sticker-sm rounded-xl p-3 ${n.read ? "bg-white" : "bg-sun"}`}>
    <button className="w-full text-left" onClick={() => void open(n)} disabled={busy}>
      <span className="block font-bold">{!n.read && <span className="mr-2">● <span className="sr-only">No leída: </span></span>}{n.kind === "reply" ? "Respondieron tu comentario" : "Comentaron tu publicación"}</span>
      {n.post_title && <span className="block truncate text-sm">en «{n.post_title}»</span>}
      {n.excerpt && <span className="line-clamp-2 text-sm text-muted">{n.excerpt}</span>}
      <span className="block text-xs text-muted">{timeAgo(n.created_at)}</span>
    </button>
    {!n.read && <button className="mt-2 text-sm font-bold underline" disabled={busy} onClick={() => void read(n.id)}>Marcar como leída</button>}
  </li>)}</ul>;
}

export function NotificationControls({ filter, setFilter }: { filter: boolean; setFilter: (value: boolean) => void }) {
  const { count, busy, readAll } = useNotifications();
  return <><button className="text-sm font-bold underline disabled:opacity-50" disabled={busy || count === 0} onClick={() => void readAll()}>Marcar todas como leídas</button>
    <div className="my-3 flex gap-2" aria-label="Filtrar notificaciones">
      <button className="btn btn-white" aria-pressed={!filter} onClick={() => setFilter(false)}>Todas</button>
      <button className="btn btn-white" aria-pressed={filter} onClick={() => setFilter(true)}>No leídas</button>
    </div></>;
}
