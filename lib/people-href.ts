/** Pure helpers for linking to people (safe in client components). */

/** only absolute http(s) URLs — never javascript:, data: … */
export function safeUrl(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

/** "@user@host" | "user@host" | URL -> a lookup key; null when it isn't one. */
export function normalizeTarget(raw: string): string | null {
  let t: string;
  try {
    t = decodeURIComponent(raw).trim();
  } catch {
    return null;
  }
  if (/^https?:\/\//i.test(t)) return safeUrl(t);
  // what a remote follow template hands over: "acct:name@host"
  t = t.replace(/^acct:/i, "");
  const m = /^@?([\w.-]+)@([\w.-]+\.[a-z0-9-]+(?::\d+)?)$/i.exec(t);
  return m ? `@${m[1]}@${m[2].toLowerCase()}` : null;
}

/** A group's member who joined with only an email (lib/groups-by-email): nobody's account, so it leads nowhere. */
export const isEmailMemberUri = (uri: string): boolean => /\/groups\/[a-z0-9_-]+#member-/.test(uri);

/** Where a person's profile lives in Publik. */
export function profileHref(handle: string | null | undefined, actorUri?: string | null): string | null {
  const h = handle ? normalizeTarget(handle) : null;
  if (h && !h.startsWith("http")) return `/people/${encodeURIComponent(h)}`;
  if (actorUri && !isEmailMemberUri(actorUri) && safeUrl(actorUri)) return `/people/${encodeURIComponent(actorUri)}`;
  return null;
}
