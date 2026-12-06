"use client";
import { useCallback, useEffect, useState } from "react";
import { api, type Post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import PostCard from "./PostCard";
import ServedAd from "./ServedAd";

type Sort = "hot" | "new" | "top";
const SORTS: { id: Sort; label: string }[] = [
  { id: "hot", label: "🔥 Hot" },
  { id: "new", label: "🆕 Nuevo" },
  { id: "top", label: "🏆 Top" },
];
const PAGE = 15;

export default function Feed({ path, defaultSort = "hot", empty, communityId }: { path: string; defaultSort?: Sort; empty?: React.ReactNode; communityId?: number }) {
  const { user, ready } = useAuth();
  const [sort, setSort] = useState<Sort>(defaultSort);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState("");

  const url = useCallback((offset: number) => `${path}${path.includes("?") ? "&" : "?"}sort=${sort}&limit=${PAGE}&offset=${offset}`, [path, sort]);

  useEffect(() => {
    if (!ready) return;
    setPosts(null); setErr("");
    api<Post[]>(url(0)).then((r) => { setPosts(r); setMore(r.length === PAGE); }).catch((e) => setErr(e.message));
  }, [url, ready, user]);

  async function loadMore() {
    const r = await api<Post[]>(url(posts!.length));
    setPosts([...posts!, ...r]); setMore(r.length === PAGE);
  }

  return (
    <div>
      <div className="mb-4 flex gap-2" role="tablist">
        {SORTS.map((s) => (
          <button key={s.id} role="tab" aria-selected={sort === s.id} onClick={() => setSort(s.id)}
            className={`btn ${sort === s.id ? "btn-sun" : "btn-white"}`}>{s.label}</button>
        ))}
      </div>
      {err && <p className="sticker rounded-xl bg-white p-4 font-bold text-red">{err}</p>}
      {communityId && <ServedAd communityId={communityId} />}
      {posts === null && !err && (
        <div className="space-y-4">{[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl border-2 border-line bg-white" />)}</div>
      )}
      {posts?.length === 0 && (
        <div className="sticker rounded-2xl bg-white p-8 text-center">{empty ?? <p className="font-bold">Aquí todavía no se ha hablado de nada. ¡Sé el primero!</p>}</div>
      )}
      <div className="space-y-4">{posts?.map((p) => <PostCard key={p.id} post={p} />)}</div>
      {more && <button onClick={loadMore} className="btn btn-white mx-auto mt-5 block">Ver más</button>}
    </div>
  );
}
