// Pide la publicación al acercar el cursor o el dedo, para que abra casi al instante.
import { api, getToken, type Comment, type Post } from "./api";

const FRESH_MS = 20_000;
/** Hilos (comentarios de primer nivel con sus respuestas) por página. */
export const THREADS = 30;
export type CommentSort = "best" | "new" | "old";
export function commentsPath(post: number | string, sort: CommentSort = "best", limit = THREADS, offset = 0, focus: number[] = [], full: number[] = []) {
  return `/posts/${post}/comments?sort=${sort}&limit=${limit}${offset ? `&offset=${offset}` : ""}${focus.map(id => `&focus=${id}`).join("")}${full.map(id => `&full=${id}`).join("")}`;
}
type Loaded = [Post, Comment[]] | null;
const cache = new Map<number, { at: number; token: string | null; data: Promise<Loaded> }>();
const previews = new Map<number, { token: string | null; post: Post }>();
const fresh = (e?: { at: number; token: string | null }) => !!e && e.token === getToken() && Date.now() - e.at < FRESH_MS;

export function prefetchPost(id: number) {
  if (fresh(cache.get(id))) return;
  const data: Promise<Loaded> = Promise.all([api<Post>(`/posts/${id}`), api<Comment[]>(commentsPath(id))]).catch(() => null);
  cache.set(id, { at: Date.now(), token: getToken(), data });
}

/** Entrega lo precargado una sola vez: después de comentar o votar se pide de nuevo. */
export function takePost(id: number): Promise<Loaded> | null {
  const entry = cache.get(id);
  cache.delete(id);
  return fresh(entry) ? entry!.data : null;
}

export const forgetPost = (id: number) => { cache.delete(id); previews.delete(id); };
/** Lo que ya muestra la tarjeta sirve para pintar la página mientras llega la respuesta. */
export const keepPreview = (post: Post) => { previews.set(post.id, { token: getToken(), post }); };
export function getPreview(id: number): Post | null {
  if (typeof window === "undefined") return null;
  const entry = previews.get(id);
  return entry && entry.token === getToken() ? entry.post : null;
}
