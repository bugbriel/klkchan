"use client";
import { useI18n } from "@/lib/i18n-client";
import { useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import Icon from "./Icon";

export default function VoteButtons({
  kind, id, score, myVote, horizontal = false,
}: { kind: "posts" | "comments"; id: number; score: number; myVote: number; horizontal?: boolean }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [s, setS] = useState(score);
  const [mine, setMine] = useState(myVote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function vote(v: 1 | -1) {
    if (!user) { window.location.href = "/login"; return; }
    if (busy) return;
    const value = mine === v ? 0 : v;
    setBusy(true);
    setError("");
    try {
      const r = await api<{ score: number; my_vote: number }>(`/${kind}/${id}/vote`, { method: "PUT", json: { value } });
      setS(r.score); setMine(r.my_vote);
    } catch { setError(t("No se pudo guardar el voto")); } finally { setBusy(false); }
  }

  return (
    <div className={`flex items-center gap-1 ${horizontal ? "flex-row" : "flex-col"}`}>
      <button disabled={busy} onClick={() => vote(1)} aria-label={t("Voto positivo")} aria-pressed={mine === 1} data-dir="up"
        className="vote-button"><Icon name="up" /></button>
      <span className="vote-score" data-dir={mine === 1 ? "up" : mine === -1 ? "down" : undefined} aria-live="polite">{s}</span>
      <button disabled={busy} onClick={() => vote(-1)} aria-label={t("Voto negativo")} aria-pressed={mine === -1} data-dir="down"
        className="vote-button"><Icon name="down" /></button>
      {error && <span role="alert" className="text-xs text-red">{error}</span>}
    </div>
  );
}
