"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api, mediaUrl, type ModStats, type User } from "@/lib/api";
import { profilePath } from "@/lib/profile-menu";
import Icon, { type IconName } from "./Icon";

function Avatar({ user, large = false }: { user: User; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [user.id, user.avatar_url]);
  const url = mediaUrl(user.avatar_url ?? null);
  return <span className={`profile-avatar ${large ? "profile-avatar-large" : ""}`} aria-hidden="true">
    {url && !failed ? <img src={url} alt="" onError={() => setFailed(true)} /> : user.username.charAt(0).toLocaleUpperCase()}
  </span>;
}

export default function ProfileMenu({ user, open, setOpen }: { user: User; open: boolean; setOpen: (open: boolean) => void }) {
  const { logout } = useAuth();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const profile = profilePath(user.username);
  const [modOpen, setModOpen] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    api<ModStats>("/moderation/stats").then(s => { if (live) setModOpen(s.open); }).catch(() => { if (live) setModOpen(null); });
    return () => { live = false; };
  }, [user.id]);
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    };
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", outside);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", outside); };
  }, [open, setOpen]);
  const item = (href: string, label: string, icon: IconName) => <Link className="profile-menu-item" href={href} prefetch={false} onClick={() => setOpen(false)}><Icon name={icon} />{label}</Link>;
  return <div className="profile-menu-root" ref={root}>
    <button ref={trigger} type="button" className="profile-trigger" aria-label={`Menú de perfil de ${user.username}`} aria-expanded={open} aria-controls="profile-panel" onClick={() => setOpen(!open)}>
      <Avatar user={user} />
      <span className="profile-trigger-name">@{user.username}</span><Icon name="down" />
    </button>
    {open && <div id="profile-panel" className="profile-panel sticker" aria-label="Menú de perfil">
      <div className="profile-panel-top"><span>Tu espacio</span><button type="button" aria-label="Cerrar menú de perfil" className="profile-close" onClick={() => { setOpen(false); trigger.current?.focus(); }}>×</button></div>
      <Link href={profile} prefetch={false} onClick={() => setOpen(false)} className="profile-summary">
        <Avatar user={user} large />
        <span className="profile-identity"><strong>{user.display_name || user.username}</strong><span>@{user.username}</span></span>
      </Link>
      <div className="profile-level"><span>{user.level}</span><strong>{user.karma} karma</strong></div>
      <dl className="profile-stats"><div><dt>Publicaciones</dt><dd>{user.post_count}</dd></div><div><dt>Comentarios</dt><dd>{user.comment_count}</dd></div><div><dt>Insignias</dt><dd>{user.badges.length}</dd></div></dl>
      <nav aria-label="Opciones de perfil">
        <div className="profile-section"><p>MI CUENTA</p>{item(profile, "Mi perfil", "user")}{item(`${profile}?editar=1`, "Editar perfil", "key")}{item(`${profile}#publicaciones`, "Mis publicaciones", "comment")}{user.badges.length > 0 && item(`${profile}#insignias`, "Mis insignias", "up")}</div>
        <div className="profile-section"><p>MI ACTIVIDAD</p>{item("/saved", "Guardados", "bookmark")}{item("/notifications", "Notificaciones", "bell")}{item("/ads", "KLKCHAN Ads", "megaphone")}{user.is_admin ? item("/admin", "Panel de administración", "explore") : modOpen !== null && item("/admin/moderation", modOpen > 0 ? `Moderación (${modOpen})` : "Moderación", "flag")}</div>
        <div className="profile-section"><p>SEGURIDAD</p>{item("/change-password", "Cambiar contraseña", "key")}</div>
        <div className="profile-signout"><button type="button" className="profile-menu-item" onClick={() => { setOpen(false); void logout(); }}><Icon name="logout" />Cerrar sesión</button></div>
      </nav>
    </div>}
  </div>;
}
