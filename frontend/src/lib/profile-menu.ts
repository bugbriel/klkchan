/** Builds the existing profile route without treating a username as a path. */
export function profilePath(username: string): string {
  return `/u/${encodeURIComponent(username)}`;
}
