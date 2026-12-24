"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n-client";
import Icon from "./Icon";

// Acceso al chat en la cabecera, con los mensajes sin leer.
export default function ChatLink() {
  const { t } = useI18n();
  const path = usePathname();
  const [count, setCount] = useState(0);
  useEffect(() => {
    let live = true;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      api<{ count: number }>("/chat/unread-count").then(r => { if (live) setCount(r.count); }).catch(() => {});
    };
    load();
    const timer = setInterval(load, 30_000);
    window.addEventListener("klk:chat-read", load);
    document.addEventListener("visibilitychange", load);
    return () => { live = false; clearInterval(timer); window.removeEventListener("klk:chat-read", load); document.removeEventListener("visibilitychange", load); };
  }, [path]);
  return (
    <Link href="/chat" className="btn btn-white relative" aria-label={t("Mensajes, {n} sin leer", { n: count })} title={t("Mensajes")}>
      <Icon name="mail" />{count > 0 && <span aria-hidden="true" className="notification-badge">{count > 99 ? "99+" : count}</span>}
    </Link>
  );
}
