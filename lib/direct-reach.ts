/** Pure helpers for who a direct message can reach (safe in client components). */

export type NoDirect = "threads" | "bridge";

/**
 * Accounts a private message never arrives at, though sending would look
 * fine: Threads keeps messages to itself, and Bridgy Fed (Bluesky, Nostr
 * and websites as fediverse accounts) passes on public posts only.
 */
export function noDirectReason(actorUri: string): NoDirect | null {
  let host: string;
  try {
    host = new URL(actorUri).hostname.toLowerCase();
  } catch {
    return null;
  }
  const at = (domain: string) => host === domain || host.endsWith(`.${domain}`);
  if (at("threads.net") || at("threads.com")) return "threads";
  if (at("brid.gy")) return "bridge";
  return null;
}

export const NO_DIRECT_TEXT: Record<NoDirect, string> = {
  threads: "Threads doesn’t take private messages from other apps.",
  bridge: "This account comes through a bridge, which doesn’t pass on private messages.",
};
