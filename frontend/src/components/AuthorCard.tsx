"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api, type User } from "@/lib/api";
import ProfileCard from "./ProfileCard";

// Quién publicó: en la columna derecha en escritorio y al final de la página en pantallas pequeñas.
// No se usa con publicaciones anónimas.
export default function AuthorCard({ username }: { username: string }) {
  const [user, setUser] = useState<User | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => { setSlot(document.getElementById("aside-slot")); }, []);
  useEffect(() => {
    let stale = false;
    setUser(null);
    api<User>(`/users/${username}`).then((u) => { if (!stale) setUser(u); }).catch(() => {});
    return () => { stale = true; };
  }, [username]);
  if (!user) return null;
  return (
    <>
      {slot && createPortal(<ProfileCard user={user} />, slot)}
      <div className="author-card-inline"><ProfileCard user={user} /></div>
    </>
  );
}
