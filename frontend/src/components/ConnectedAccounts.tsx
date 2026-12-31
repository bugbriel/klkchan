"use client";
import { useEffect, useState } from "react";
import { api, type User } from "@/lib/api";
import { useI18n } from "@/lib/i18n-client";
import { PROVIDER_NAMES, startUrl, useProviders, type Provider } from "@/lib/oauth";
import ProviderMark from "./ProviderMark";

const RESULTS: Record<string, string> = {
  linked_other: "Esa cuenta ya está conectada a otro usuario, o ya tienes otra conectada.",
  cancelled: "Cancelaste la entrada.",
  provider: "No pudimos completar la entrada con ese servicio. Inténtalo de nuevo.",
};

export default function ConnectedAccounts({ user }: { user: User }) {
  const { t } = useI18n();
  const offered = useProviders();
  const [linked, setLinked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    api<string[]>("/users/me/identities").then(setLinked).catch(() => {});
    const query = new URLSearchParams(window.location.search);
    setError(RESULTS[query.get("error") ?? ""] ?? "");
    if (query.get("linked")) setNotice("Cuenta conectada.");
  }, [user.id]);

  async function disconnect(provider: Provider) {
    setError(""); setNotice("");
    try {
      await api(`/users/me/identities/${provider}`, { method: "DELETE" });
      setLinked(list => list.filter(name => name !== provider));
      setNotice("Cuenta desconectada.");
    } catch (e) { setError((e as Error).message); }
  }

  const shown = (Object.keys(PROVIDER_NAMES) as Provider[]).filter(p => offered.includes(p) || linked.includes(p));
  if (shown.length === 0) return null;
  return (
    <section className="panel space-y-3" aria-labelledby="connected-title">
      <h2 id="connected-title" className="text-lg font-bold">{t("Cuentas conectadas")}</h2>
      {shown.map(provider => (
        <div key={provider} className="flex flex-wrap items-center gap-3">
          <ProviderMark provider={provider} /><strong>{PROVIDER_NAMES[provider]}</strong>
          {linked.includes(provider)
            ? <button type="button" className="btn btn-white ml-auto" onClick={() => disconnect(provider)}>{t("Desconectar")}</button>
            : <a className="btn btn-white ml-auto" href={startUrl(provider, { link: "true" })}>{t("Conectar")}</a>}
        </div>
      ))}
      {error && <p role="alert" className="text-sm font-bold text-red">{t(error)}</p>}
      {notice && <p role="status" className="text-sm font-bold">{t(notice)}</p>}
    </section>
  );
}
