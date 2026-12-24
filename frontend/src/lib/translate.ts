"use client";
// Traducción de lo que escribe la gente. Las tarjetas piden a la vez y va una sola petición.
import { useEffect, useState } from "react";
import { api } from "./api";
import { useI18n } from "./i18n-client";
import type { Lang } from "./i18n";

export type Translated = { title?: string | null; body?: string | null };
type Kind = "post" | "comment";
type Waiting = { lang: Lang; kind: Kind; id: number; done: (value: Translated | null) => void };
type Answer = { enabled: boolean; posts: Record<string, Translated>; comments: Record<string, Translated> };

let off = false; // el servidor no tiene traducción: no insistir
let queue: Waiting[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
const cache = new Map<string, Promise<Translated | null>>();

async function flush() {
  timer = undefined;
  const batch = queue;
  queue = [];
  for (const lang of ["es", "en"] as const) {
    const mine = batch.filter(w => w.lang === lang);
    // Los mismos topes que acepta el servidor.
    while (mine.length) {
      const part = mine.splice(0, 60);
      const ids = (kind: Kind) => [...new Set(part.filter(w => w.kind === kind).map(w => w.id))];
      let answer: Answer | null = null;
      if (!off) {
        try { answer = await api<Answer>("/translations", { method: "POST", json: { lang, posts: ids("post"), comments: ids("comment") } }); }
        catch { /* sin traducción: se queda el original */ }
      }
      if (answer && !answer.enabled) off = true;
      for (const w of part) w.done((w.kind === "post" ? answer?.posts : answer?.comments)?.[w.id] ?? null);
    }
  }
}

function request(lang: Lang, kind: Kind, id: number, source: string) {
  const key = `${lang}:${kind}:${id}:${source}`;
  let found = cache.get(key);
  if (!found) {
    found = new Promise<Translated | null>(done => {
      queue.push({ lang, kind, id, done });
      timer ??= setTimeout(() => void flush(), 30);
    });
    cache.set(key, found);
    // Si no llegó nada se vuelve a intentar la próxima vez.
    void found.then(value => { if (!value && !off) cache.delete(key); });
  }
  return found;
}

/** `source` es el texto original: si cambia, se pide de nuevo. Vacío = no traducir. */
export function useTranslated(kind: Kind, id: number, source: string) {
  const { lang } = useI18n();
  const key = `${lang}:${source}`;
  const [result, setResult] = useState<{ key: string; value: Translated } | null>(null);
  const [original, setOriginal] = useState(false);
  useEffect(() => {
    if (!source.trim() || off) return;
    let live = true;
    void request(lang, kind, id, source).then(value => { if (live && value) setResult({ key, value }); });
    return () => { live = false; };
  }, [lang, kind, id, source, key]);
  const value = result?.key === key ? result.value : null;
  return { text: original ? null : value, available: !!value, original, toggle: () => setOriginal(o => !o) };
}
