// Mide cuánto tiempo está en pantalla cada publicación, solo para quien activó "Para ti".
import { api } from "./api";

const IDLE_MS = 60_000; // sin tocar nada no se sigue contando
const FLUSH_MS = 10_000;
type Watch = { id: number; inView: boolean; since: number | null };

const watched = new Map<Element, Watch>();
const totals = new Map<number, number>();
let observer: IntersectionObserver | null = null;
let lastInput = 0;

const key = (username: string) => `klk_reads_${username}`;
export const readingEnabled = (username: string) => localStorage.getItem(key(username)) === "1";
export function setReading(username: string, on: boolean) {
  if (on) localStorage.setItem(key(username), "1");
  else { localStorage.removeItem(key(username)); discard(); }
}

function close(w: Watch) {
  if (w.since === null) return;
  const ms = Math.min(performance.now(), lastInput + IDLE_MS) - w.since;
  if (ms > 0) totals.set(w.id, (totals.get(w.id) ?? 0) + ms);
  w.since = null;
}
const open = (w: Watch) => { if (w.inView && document.visibilityState === "visible") w.since = performance.now(); };

function discard() {
  totals.clear();
  watched.forEach(w => { w.since = null; });
}

export function flushReads() {
  watched.forEach(w => { close(w); open(w); });
  const reads = [...totals].slice(0, 50).map(([post_id, ms]) => ({ post_id, ms: Math.min(600_000, Math.round(ms)) })).filter(r => r.ms > 0);
  totals.clear();
  if (reads.length) api("/reads", { method: "POST", json: { reads }, keepalive: true }).catch(() => {});
}

function start() {
  lastInput = performance.now();
  const touched = () => {
    const now = performance.now();
    if (now - lastInput > IDLE_MS) watched.forEach(w => { close(w); lastInput = now; open(w); });
    lastInput = now;
  };
  for (const name of ["scroll", "pointermove", "pointerdown", "keydown", "touchstart"]) window.addEventListener(name, touched, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") { flushReads(); watched.forEach(close); }
    else { lastInput = performance.now(); watched.forEach(open); }
  });
  window.addEventListener("klk:logout", discard); // nunca se envía con otra cuenta
  window.setInterval(flushReads, FLUSH_MS);
  observer = new IntersectionObserver(entries => {
    for (const e of entries) {
      const w = watched.get(e.target);
      if (!w) continue;
      // Media tarjeta, o media pantalla si la publicación es muy larga.
      const inView = e.intersectionRatio >= 0.5 || e.intersectionRect.height >= window.innerHeight / 2;
      if (inView === w.inView) continue;
      close(w);
      w.inView = inView;
      open(w);
    }
  }, { threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] });
}

export function watchPost(element: Element, id: number): () => void {
  if (!observer) start();
  watched.set(element, { id, inView: false, since: null });
  observer!.observe(element);
  return () => {
    const w = watched.get(element);
    if (w) close(w);
    observer!.unobserve(element);
    watched.delete(element);
  };
}
