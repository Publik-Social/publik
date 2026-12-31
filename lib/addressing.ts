/**
 * ActivityPub addressing rules for inbound posts — pure, so they can be
 * tested without a live federation.
 */

const PUBLIC = new Set([
  "https://www.w3.org/ns/activitystreams#Public",
  "as:Public",
  "Public",
]);

/**
 * A direct message is addressed to the recipient with no public AND no
 * follower audience. Mastodon sends a followers-only post that mentions
 * you as `to: [sender's followers], cc: [you]` — that is a mention in the
 * stream, not a DM.
 *
 * The sender's followers collection is matched exactly when we know it;
 * when the actor couldn't be fetched, any `…/followers` collection counts,
 * erring toward the stream rather than hiding a post in the inbox.
 */
export function isDirectMessage({
  recipient,
  addressing,
  senderFollowers,
}: {
  recipient: string;
  addressing: string[];
  senderFollowers?: string | null;
}): boolean {
  if (!addressing.includes(recipient)) return false;
  const hasWiderAudience = addressing.some(
    (uri) =>
      PUBLIC.has(uri) ||
      (senderFollowers ? uri === senderFollowers : /\/followers\/?$/.test(uri)),
  );
  return !hasWiderAudience;
}

/** Every to/cc/bto/bcc/audience URI of a stored ActivityPub object (strings or {id} objects). */
export function audienceOf(object: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const key of ["to", "cc", "bto", "bcc", "audience"]) {
    const v = object[key];
    for (const x of Array.isArray(v) ? v : v == null ? [] : [v]) {
      const uri = typeof x === "string" ? x : typeof (x as { id?: unknown })?.id === "string" ? (x as { id: string }).id : null;
      if (uri) out.push(uri);
    }
  }
  return out;
}

/** Public = addressed to the Public collection (to or cc — unlisted counts). Boostable only then. */
export function isPublicObject(objectJson: string | null | undefined): boolean {
  if (!objectJson) return false;
  try {
    return audienceOf(JSON.parse(objectJson) as Record<string, unknown>).some((u) => PUBLIC.has(u));
  } catch {
    return false;
  }
}

/**
 * Does a stored ActivityPub object tag `actorUri` with a Mention? Servers
 * put the person they @-tag in `tag` even when the addressing doesn't show
 * it (an edit, a post fetched to fill in a thread), so this is the second
 * way a mention is recognised.
 */
export function tagsActor(objectJson: string | null | undefined, actorUri: string): boolean {
  if (!objectJson) return false;
  try {
    const tags = (JSON.parse(objectJson) as { tag?: unknown }).tag;
    const list = Array.isArray(tags) ? tags : tags ? [tags] : [];
    return list.some((t) => {
      const tag = t as { type?: unknown; href?: unknown };
      return tag?.type === "Mention" && typeof tag.href === "string" && tag.href.replace(/\/$/, "") === actorUri.replace(/\/$/, "");
    });
  } catch {
    return false;
  }
}
