"use client";
import { useEffect, useState } from "react";
import { api } from "./api";

export const COMMUNITIES_EVENT = "klk:communities-changed";

/** Avisa a todas las vistas de que cambiaron las membresías o los datos de una comunidad. */
export function notifyCommunitiesChanged() {
  window.dispatchEvent(new Event(COMMUNITIES_EVENT));
}

/** Número que sube con cada aviso: úsalo como dependencia para volver a pedir datos. */
export function useCommunitiesVersion() {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(COMMUNITIES_EVENT, bump);
    return () => window.removeEventListener(COMMUNITIES_EVENT, bump);
  }, []);
  return version;
}

const pending = new Map<string, Promise<void>>();

/** Unirse o salir. Los clics repetidos comparten la misma petición en curso. */
export function setMembership(slug: string, join: boolean): Promise<void> {
  let request = pending.get(slug);
  if (!request) {
    request = api<void>(`/communities/${slug}/join`, { method: join ? "POST" : "DELETE" })
      .then(notifyCommunitiesChanged)
      .finally(() => { pending.delete(slug); });
    pending.set(slug, request);
  }
  return request;
}
