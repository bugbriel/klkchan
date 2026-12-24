"use client";
import { useI18n } from "@/lib/i18n-client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

// Con una versión nueva publicada, la pestaña se actualiza al cambiar de página;
// mientras tanto solo avisa, para no borrar lo que se esté escribiendo.
export default function UpdateNotice() {
  const path = usePathname();
  const { t } = useI18n();
  const [stale, setStale] = useState(false);
  const last = useRef(path);

  useEffect(() => {
    if (stale) return;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch("/version", { cache: "no-store" });
        const { build } = await r.json();
        if (build && build !== process.env.NEXT_PUBLIC_BUILD) setStale(true);
      } catch { /* sin conexión: se vuelve a intentar */ }
    };
    const timer = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [stale]);

  useEffect(() => {
    if (stale && path !== last.current) window.location.reload();
    last.current = path;
  }, [path, stale]);

  if (!stale) return null;
  return (
    <div role="status" className="update-notice">
      <span>{t("Hay una versión nueva de KLKChan.")}</span>
      <button type="button" className="btn btn-red" onClick={() => window.location.reload()}>{t("Actualizar")}</button>
    </div>
  );
}
