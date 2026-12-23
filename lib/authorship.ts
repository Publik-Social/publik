/**
 * Whether a post from another server may carry the byline it states.
 *
 * A server can vouch for its own people and nobody else, so a post counts
 * only when its address and the writer it names are on the same server.
 * This reads the stored JSON itself, because that is what the feed, the
 * reader and the profile pages take the byline from. Free of other imports,
 * so lib/social can use it.
 */

/** The server an address is on; "www." makes no difference. */
export function hostOf(uri: string | null | undefined): string | null {
  try {
    const u = new URL(uri ?? "");
    return /^https?:$/.test(u.protocol) ? u.host.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
}

export function sameServer(a: string | null | undefined, b: string | null | undefined): boolean {
  const host = hostOf(a);
  return host != null && host === hostOf(b);
}

/** Everyone a post names as its writer (PeerTube names the person and their channel). */
function writersOf(post: { attributedTo?: unknown }): string[] {
  const named = Array.isArray(post.attributedTo) ? post.attributedTo : [post.attributedTo];
  return named
    .map((w) => (typeof w === "string" ? w : w && typeof w === "object" ? (w as { id?: unknown }).id : null))
    .filter((w): w is string => typeof w === "string");
}

/**
 * True when the post at `objectUri` may be shown under the byline it states.
 * With `sender` (whoever delivered it as their own), it must be theirs too.
 */
export function bylineHolds(post: unknown, objectUri: string | null | undefined, sender?: string): boolean {
  let p = post;
  if (typeof p === "string") {
    try {
      p = JSON.parse(p);
    } catch {
      return false;
    }
  }
  if (!p || typeof p !== "object") return false;
  const writers = writersOf(p);
  // a post without an address can't be mistaken for someone else's
  if (objectUri && !writers.every((w) => sameServer(w, objectUri))) return false;
  if (sender == null) return true;
  return (!objectUri || sameServer(sender, objectUri)) && (writers.length === 0 || writers.includes(sender));
}
