"use client";
import Feed from "@/components/Feed";

export default function Explore() {
  return (
    <div>
      <h1 className="mb-1 font-display text-2xl">🔥 Explorar</h1>
      <p className="mb-4 font-semibold text-muted">Lo que más se está hablando ahora en KLK.</p>
      <Feed path="/timelines/public" defaultSort="hot" />
    </div>
  );
}
