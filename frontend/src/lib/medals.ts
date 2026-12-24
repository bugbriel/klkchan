// Medallas que gana cada publicación por lo que logra. Se calculan al mostrarla.
export type PostMedal = { id: "gold" | "silver" | "bronze" | "talk"; label: string; about: string };

const RANKS: [number, PostMedal["id"], string][] = [[100, "gold", "Oro"], [25, "silver", "Plata"], [5, "bronze", "Bronce"]];
const TALK = 10;

export function postMedals(score: number, comments: number): PostMedal[] {
  const medals: PostMedal[] = [];
  const rank = RANKS.find(([points]) => score >= points);
  if (rank) medals.push({ id: rank[1], label: rank[2], about: `${rank[0]} puntos o más` });
  if (comments >= TALK) medals.push({ id: "talk", label: "Conversada", about: `${TALK} comentarios o más` });
  return medals;
}
