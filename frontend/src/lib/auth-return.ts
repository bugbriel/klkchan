// Only the explicitly supported destination is accepted, never an external URL.
export function authDestination(fallback: string): string {
  return new URLSearchParams(window.location.search).get("next") === "/ads" ? "/ads" : fallback;
}
