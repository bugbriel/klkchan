"use client";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n-client";

/** El aviso solo refleja el estado del navegador; un 500 no implica desconexión. */
export default function OfflineBanner() {
  const { t } = useI18n();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const changed = () => {
      const isOffline = !navigator.onLine;
      setOffline(isOffline);
      if (!isOffline) window.dispatchEvent(new Event("klk:retry-network"));
    };
    setOffline(!navigator.onLine);
    window.addEventListener("offline", changed);
    window.addEventListener("online", changed);
    return () => { window.removeEventListener("offline", changed); window.removeEventListener("online", changed); };
  }, []);
  if (!offline) return null;
  return <div className="site-banner" role="status">
    <p>{t("No tienes conexión. Revisa tu internet e inténtalo de nuevo.")}</p>
    <button type="button" className="btn btn-white mt-2" onClick={() => window.dispatchEvent(new Event("klk:retry-network"))}>{t("Reintentar")}</button>
  </div>;
}
