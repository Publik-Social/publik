/** Starting a private message: whom she can pick, and what a typed address leads to. Shared by the website and the app. */
import { config } from "@/lib/config";
import { NO_DIRECT_TEXT, noDirectReason } from "@/lib/direct-reach";
import { listFollowers } from "@/lib/followers";
import { hiddenActors } from "@/lib/muted";
import { getRemoteProfile, type RemoteProfile } from "@/lib/remote-profile";
import { listFollowing } from "@/lib/social";

export type MessagePerson = { uri: string; name: string | null; handle: string | null; avatar: string | null };

/** People she follows, then her readers: whoever a message can reach. */
export function messagePeople(): MessagePerson[] {
  const hidden = hiddenActors();
  const people = new Map<string, MessagePerson>();
  for (const p of [...listFollowing(), ...listFollowers()]) {
    if (people.has(p.actor_uri) || hidden.has(p.actor_uri) || noDirectReason(p.actor_uri)) continue;
    people.set(p.actor_uri, { uri: p.actor_uri, name: p.name, handle: p.handle, avatar: p.avatar ?? null });
  }
  return [...people.values()].slice(0, 1000);
}

/** The person at an address, or why she can't write to them. */
export async function findRecipient(to: string): Promise<{ person: RemoteProfile } | { problem: string }> {
  // said before looking them up: Threads and the bridge would only answer with a puzzle
  const typedHost = /^@?[^@\s]+@([^@\s/]+)$/.exec(to)?.[1];
  const unreachable = noDirectReason(typedHost ? `https://${typedHost}` : to);
  if (unreachable) return { problem: NO_DIRECT_TEXT[unreachable] };
  const result = await getRemoteProfile(to);
  if (!result.ok) {
    return {
      problem:
        result.error === "invalid"
          ? "Pick someone from the list, or type their whole address, like @name@mastodon.social."
          : result.error === "unreachable"
            ? "Their server didn’t answer. Try again in a moment."
            : `Couldn’t find anyone at ${to}.`,
    };
  }
  const p = result.profile;
  const cannot = noDirectReason(p.actorUri);
  if (cannot) return { problem: NO_DIRECT_TEXT[cannot] };
  if (p.actorUri === `${config.origin}/users/${config.handle}`) return { problem: "That’s you." };
  if (hiddenActors().has(p.actorUri)) return { problem: `You’ve muted or blocked ${p.name}. Undo that in Settings to write to them.` };
  return { person: p };
}
