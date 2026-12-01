"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, timeAgo, type Notification } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function Notifications() {
  const { user, ready } = useAuth();
  const [list, setList] = useState<Notification[] | null>(null);

  useEffect(() => {
    if (user) api<Notification[]>("/notifications").then(setList).catch(() => setList([]));
  }, [user]);

  if (ready && !user) return <p className="font-bold"><Link href="/login" className="text-red underline">Inicia sesión</Link> para ver tus notificaciones.</p>;

  async function readAll() {
    await api("/notifications/read", { method: "POST" });
    setList((l) => l?.map((n) => ({ ...n, read: true })) ?? null);
  }

  return (
    <div>
      <div className="mb-4 flex items-center">
        <h1 className="font-display text-2xl">🔔 Notificaciones</h1>
        <button onClick={readAll} className="btn btn-white ml-auto">Marcar todas como leídas</button>
      </div>
      {list?.length === 0 && <p className="sticker rounded-2xl bg-white p-6 font-bold">Todo tranquilo por aquí.</p>}
      <ul className="space-y-2">
        {list?.map((n) => (
          <li key={n.id}>
            <Link href={`/post/${n.post_id}`} className={`sticker-sm flex items-center gap-3 rounded-xl p-3 ${n.read ? "bg-white" : "bg-sun"}`}>
              <span className="text-xl">{n.kind === "reply" ? "↩" : "💬"}</span>
              <span className="flex-1 font-bold">{n.kind === "reply" ? "Respondieron tu comentario" : "Comentaron tu publicación"}</span>
              <span className="text-sm text-muted">{timeAgo(n.created_at)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
