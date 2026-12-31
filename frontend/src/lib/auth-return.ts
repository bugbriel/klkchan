// Solo destinos internos explícitos; nunca aceptar URLs externas ni rutas arbitrarias.
export function authDestination(fallback: string): string {
  const next = new URLSearchParams(window.location.search).get("next");
  return next === "/ads" || (next !== null && /^\/settings\/(account|profile|preferences)$/.test(next)) || (next !== null && /^\/post\/[1-9][0-9]*$/.test(next)) ? next! : fallback;
}
