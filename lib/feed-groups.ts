/** Posts in the feed that came through a group she's in: which group, and the post without the group's wrapping. */
import { WROTE } from "@/lib/group-words";
import type { FollowingItem } from "@/lib/social";

/** A group she's in, as the feed shows it. */
export type FeedGroup = { actorUri: string; name: string | null; handle: string; private: boolean };

type Row = FollowingItem;

/** The group that passed this row on: it boosted it, or (members-only) sent it as its own copy. */
export function groupOfRow(item: Row, groups: Map<string, FeedGroup>): FeedGroup | null {
  if (groups.size === 0) return null;
  const direct = groups.get(item.actor_uri);
  if (direct && (item.activity_type === "Announce" || item.activity_type === "Create")) return direct;
  for (const p of item.reposters ?? []) {
    const g = groups.get(p.uri);
    if (g) return g;
  }
  return null;
}

/**
 * A members-only group's copy, and in any group a post by someone who joined
 * with an email, starts "Lea wrote:", in the group's language (federation/groups.ts
 * buildCopyNote): show Lea as the writer, and the post without that line.
 */
export function unwrapCopy(item: Row, group: FeedGroup | null): Row | null {
  if (!group || item.activity_type !== "Create" || item.actor_uri !== group.actorUri) return null;
  const m = WROTE.exec(item.content ?? "");
  if (!m) return null;
  return { ...item, actor_name: m[1], actor_handle: null, actor_avatar: null, content: (item.content ?? "").slice(m[0].length) };
}

/**
 * A post written for a group starts with the group's address ("@testers
 * Testing…"): that's how it reached the group, not something to read. Take
 * it off the front wherever the group is already said.
 */
export function withoutGroupMention(item: Row, groups: (FeedGroup | null)[]): Row {
  const text = item.content;
  const users = new Set(groups.flatMap((g) => (g ? [g.handle.replace(/^@/, "").split("@")[0].toLowerCase()] : [])).filter(Boolean));
  if (!text || users.size === 0) return item;
  // the run of @mentions the text starts with, minus the group's own
  const lead = /^(\s*@[\w.-]+(?:@[\w.:-]+)?[\s,]*)+/.exec(text)?.[0] ?? "";
  if (!lead) return item;
  const kept = lead.split(/[\s,]+/).filter((m) => m && !users.has(m.replace(/^@/, "").split("@")[0].toLowerCase()));
  const rest = text.slice(lead.length);
  const out = kept.length > 0 ? `${kept.join(" ")} ${rest}` : rest;
  return out === text ? item : { ...item, content: out };
}
