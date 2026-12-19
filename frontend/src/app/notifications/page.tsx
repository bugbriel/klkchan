"use client";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { useNotifications } from "@/lib/notifications";
import { NotificationControls, NotificationList } from "@/components/NotificationList";

function group(date: string) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  const value = new Date(date.endsWith("Z") || /[+-]\d\d:\d\d$/.test(date) ? date : date + "Z");
  return value >= today ? "Hoy" : value >= yesterday ? "Ayer" : "Anteriores";
}
export default function Notifications() {
  const { user, ready } = useAuth();
  const { feeds, count, loading, error, more, refresh, ensure } = useNotifications();
  const [filter, setFilter] = useState(false);
  if (ready && !user) return <p className="font-bold"><Link href="/login" className="text-red underline">Inicia sesión</Link> para ver tus notificaciones.</p>;
  const { list, hasMore } = feeds[filter ? 1 : 0];
  const items = list;
  return <div>
    <h1 className="font-display text-2xl">Notificaciones</h1>
    <p className="my-2 font-bold">{count} sin leer</p>
    <NotificationControls filter={filter} setFilter={value => { setFilter(value); ensure(value); }} />
    {error && <p role="alert" className="my-3 font-bold text-red">{error} <button className="underline" onClick={() => void refresh()}>Reintentar</button></p>}
    {loading && !list.length && <div role="status" className="space-y-2"><span className="sr-only">Cargando notificaciones</span>{[1, 2, 3].map(i => <div key={i} className="h-20 animate-pulse rounded-xl bg-gray-200" />)}</div>}
    {!loading && !items.length && !error && <p className="sticker rounded-2xl bg-white p-6 font-bold">{hasMore ? "No hay notificaciones en esta selección todavía. Carga más para continuar." : "Todo tranquilo por aquí."}</p>}
    {(["Hoy", "Ayer", "Anteriores"] as const).map(label => {
      const section = items.filter(n => group(n.created_at) === label);
      return section.length ? <section key={label} className="my-4"><h2 className="mb-2 font-bold">{label}</h2><NotificationList items={section} /></section> : null;
    })}
    {hasMore && <button className="btn btn-white mt-4" disabled={loading} onClick={() => void more(filter)}>{loading ? "Cargando…" : "Cargar más"}</button>}
  </div>;
}
