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
const month = new Intl.DateTimeFormat("es-DO", { month: "long", year: "numeric" });

// Tarjeta de perfil. `page` es la versión grande (portada y título de la página).
export default function ProfileCard({ user: u, page = false, children }: { user: User; page?: boolean; children?: React.ReactNode }) {
  const name = u.display_name || `@${u.username}`;
  const photo = mediaUrl(u.avatar_url ?? null);
  return (
    <section className={`profile-card ${page ? "profile-card-page" : ""}`} aria-label={`Perfil de @${u.username}`}>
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
            <span className="profile-rank"><Icon name={RANKS[u.level] ?? "sprout"} width={14} height={14} />{u.level}</span>
            <RoleBadge kind={u.is_admin ? "admin" : null} />
          </p>
        </div>
      </div>
      <p className="profile-meta">
        <span className="profile-points"><strong>{u.karma}</strong> puntos</span>
        <span className="profile-since"><Icon name="calendar" width={14} height={14} />Se unió en {month.format(new Date(u.created_at))}</span>
      </p>
      {u.bio && <p className="profile-bio">{u.bio}</p>}
      <dl className="profile-counts">
        <div><dt>Publicaciones</dt><dd>{u.post_count}</dd></div>
        <div><dt>Comentarios</dt><dd>{u.comment_count}</dd></div>
        <div><dt>Medallas</dt><dd>{u.badges.length}</dd></div>
      </dl>
      {u.badges.length > 0 && (
        <ul id={page ? "insignias" : undefined} className="profile-medals" aria-label="Medallas">
          {u.badges.map((b) => (
            <li key={b} className="profile-badge" title={MEDALS[b]?.about}>
              <Icon name={MEDALS[b]?.icon ?? "trophy"} width={14} height={14} />{b}
              {MEDALS[b] && <span className="sr-only">: {MEDALS[b].about}</span>}
            </li>
          ))}
        </ul>
      )}
      {children}
    </section>
  );
}
