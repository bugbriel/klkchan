"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function VoteButtons({
  kind, id, score, myVote, horizontal = false,
}: { kind: "posts" | "comments"; id: number; score: number; myVote: number; horizontal?: boolean }) {
  const { user } = useAuth();
  const [s, setS] = useState(score);
  const [mine, setMine] = useState(myVote);
  const [busy, setBusy] = useState(false);

  async function vote(v: 1 | -1) {
    if (!user) { window.location.href = "/login"; return; }
    if (busy) return;
    const value = mine === v ? 0 : v;
    setBusy(true);
    try {
      const r = await api<{ score: number; my_vote: number }>(`/${kind}/${id}/vote`, { method: "PUT", json: { value } });
      setS(r.score); setMine(r.my_vote);
    } finally { setBusy(false); }
  }

  return (
    <div className={`flex items-center gap-1 ${horizontal ? "flex-row" : "flex-col"}`}>
      <button onClick={() => vote(1)} aria-label="Voto positivo" aria-pressed={mine === 1}
        className={`h-8 w-8 rounded-lg border-2 border-ink font-black leading-none ${mine === 1 ? "bg-red text-white" : "bg-white hover:bg-sun"}`}>▲</button>
      <span className="min-w-6 text-center font-black tabular-nums">{s}</span>
      <button onClick={() => vote(-1)} aria-label="Voto negativo" aria-pressed={mine === -1}
        className={`h-8 w-8 rounded-lg border-2 border-ink font-black leading-none ${mine === -1 ? "bg-blue text-white" : "bg-white hover:bg-sun"}`}>▼</button>
    </div>
  );
}
