"use client";
import { useI18n } from "@/lib/i18n-client";
import Link from "next/link";
import { mediaUrl, type User } from "@/lib/api";
import { RoleBadge, VerifiedMark } from "./Badges";
import Icon, { type IconName } from "./Icon";
import { communityColor } from "./MyCommunities";

const RANKS: Record<string, IconName> = { Novato: "sprout", Vecino: "home", Compay: "communities", Cacique: "flame", Leyenda: "trophy" };
const MEDALS: Record<string, { icon: IconName; about: string }> = {
  Fundador: { icon: "flag", about: "Fundó una comunidad" },
  Publicador: { icon: "pencil", about: "10 publicaciones o más" },
  Conversador: { icon: "comment", about: "50 comentarios o más" },
  Querido: { icon: "heart", about: "100 puntos o más" },
};
const MONTH = {
  es: new Intl.DateTimeFormat("es-DO", { month: "long", year: "numeric" }),
  en: new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }),
};

// Tarjeta de perfil. `page` es la versión grande (portada y título de la página).
export default function ProfileCard({ user: u, page = false, children }: { user: User; page?: boolean; children?: React.ReactNode }) {
  const { t, lang } = useI18n();
  const name = u.display_name || `@${u.username}`;
  const photo = mediaUrl(u.avatar_url ?? null);
  const role = u.is_admin ? "admin" : u.is_moderator ? "mod" : null;
  return (
    <section className={`profile-card ${page ? "profile-card-page" : ""} ${role ? `profile-card-${role}` : ""}`} aria-label={t("Perfil de @{name}", { name: u.username })}>
      {page && <div className="profile-cover" style={{ background: `linear-gradient(120deg, ${communityColor(u.username)}, ${communityColor(u.username + "klk")})` }} />}
      <div className="profile-head">
        {photo
          ? <img src={photo} alt="" className="profile-photo" />
          : <span className="profile-photo avatar-fill" aria-hidden="true">{u.username[0].toUpperCase()}</span>}
        <div className="min-w-0">
          <div className="profile-name">
            {page ? <h1>{name}</h1> : <Link href={`/u/${u.username}`} className="hover:underline">{name}</Link>}
            {u.is_verified && <VerifiedMark size={page ? 22 : 18} />}
          </div>
          {u.display_name && <p className="profile-handle">@{u.username}</p>}
          <p className="profile-chips">
            <span className="profile-rank"><Icon name={RANKS[u.level] ?? "sprout"} width={14} height={14} />{t(u.level)}</span>
            <RoleBadge kind={role} about={role === "mod" ? "Modera al menos una comunidad" : undefined} />
          </p>
        </div>
      </div>
      <p className="profile-meta">
        <span className="profile-points"><strong>{u.karma}</strong> {t(u.karma === 1 ? "punto" : "puntos")}</span>
        <span className="profile-since"><Icon name="calendar" width={14} height={14} />{t("Se unió en {date}", { date: MONTH[lang].format(new Date(u.created_at)) })}</span>
      </p>
      {u.bio && <p className="profile-bio">{u.bio}</p>}
      <dl className="profile-counts">
        <div><dt>{t(u.post_count === 1 ? "Publicación" : "Publicaciones")}</dt><dd>{u.post_count}</dd></div>
        <div><dt>{t(u.comment_count === 1 ? "Comentario" : "Comentarios")}</dt><dd>{u.comment_count}</dd></div>
        <div><dt>{t(u.badges.length === 1 ? "Medalla" : "Medallas")}</dt><dd>{u.badges.length}</dd></div>
      </dl>
      {u.badges.length > 0 && (
        <ul id={page ? "insignias" : undefined} className="profile-medals" aria-label={t("Medallas")}>
          {u.badges.map((b) => (
            <li key={b} className="profile-badge" title={MEDALS[b] && t(MEDALS[b].about)}>
              <Icon name={MEDALS[b]?.icon ?? "trophy"} width={14} height={14} />{t(b)}
              {MEDALS[b] && <span className="sr-only">: {t(MEDALS[b].about)}</span>}
            </li>
          ))}
        </ul>
      )}
      {children}
    </section>
  );
}
