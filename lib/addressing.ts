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
