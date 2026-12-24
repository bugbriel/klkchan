"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n-client";
import Icon from "./Icon";
import { api, type User } from "@/lib/api";
import ProfileCard from "./ProfileCard";

// Quién publicó: en la columna derecha en escritorio y al final de la página en pantallas pequeñas.
// No se usa con publicaciones anónimas.
export default function AuthorCard({ username }: { username: string }) {
  const [user, setUser] = useState<User | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const { user: me } = useAuth();
  const { t } = useI18n();
  useEffect(() => { setSlot(document.getElementById("aside-slot")); }, []);
  useEffect(() => {
    let stale = false;
    setUser(null);
    api<User>(`/users/${username}`).then((u) => { if (!stale) setUser(u); }).catch(() => {});
    return () => { stale = true; };
  }, [username]);
  if (!user) return null;
  const message = me && me.username !== user.username
    ? <Link href={`/chat?u=${user.username}`} className="btn btn-white mt-3 w-full"><Icon name="mail" width={18} height={18} /> {t("Enviar mensaje")}</Link>
    : null;
  return (
    <>
      {slot && createPortal(<ProfileCard user={user}>{message}</ProfileCard>, slot)}
      <div className="author-card-inline"><ProfileCard user={user}>{message}</ProfileCard></div>
    </>
  );
}
