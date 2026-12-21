"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useNotifications } from "@/lib/notifications";
import Icon from "./Icon";
import { NotificationControls, NotificationList } from "./NotificationList";

export default function NotificationBell({ open, setOpen }: { open: boolean; setOpen: (open: boolean) => void }) {
  const { feeds, count, loading, error, refresh, ensure } = useNotifications();
  const [filter, setFilter] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", key); document.addEventListener("pointerdown", outside);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", outside); };
  }, [open]);
  const list = feeds[filter ? 1 : 0].list;
  const items = list;
  return <div ref={root} className="relative">
    <button ref={button} className="btn btn-white relative" aria-label={`Notificaciones, ${count} sin leer`} aria-expanded={open} aria-controls="notification-panel" onClick={() => { if (!open) void refresh(); setOpen(!open); }}>
      <Icon name="bell" />{count > 0 && <span aria-hidden="true" className="absolute -right-2 -top-2 min-w-5 rounded-full border-2 border-ink bg-sun px-1 text-center text-xs font-black">{count > 99 ? "99+" : count}</span>}
    </button>
    {open && <div ref={panel} tabIndex={-1} id="notification-panel" aria-label="Notificaciones" className="notification-panel sticker rounded-2xl bg-white p-4">
      <h2 className="font-display text-xl">Notificaciones</h2>
      <NotificationControls filter={filter} setFilter={value => { setFilter(value); ensure(value); }} />
      {error && <p role="alert" className="my-2 text-sm font-bold text-red">{error} <button className="underline" onClick={() => void refresh()}>Reintentar</button></p>}
      {loading && !list.length ? <p role="status">Cargando notificaciones…</p> : items.length ? <NotificationList items={items.slice(0, 10)} close={() => setOpen(false)} /> : !error && <p>Todo tranquilo por aquí.</p>}
      <Link href="/notifications" className="mt-4 block font-bold underline" onClick={() => setOpen(false)}>Ver todas las notificaciones</Link>
    </div>}
  </div>;
}
