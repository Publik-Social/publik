/**
 * Subscribe/unsubscribe logic, shared by the /following form (server action)
 * and the app's API.
 */
import { Follow, Group, Undo, isActor } from "@fedify/vocab";
import { groupIsMembersOnly, ownGroups } from "@/lib/joined-groups";
import { db, newId } from "@/db/client";
import { config } from "@/lib/config";
import { federation } from "@/federation";
import { removeFollowing } from "@/lib/social";

export type FollowResult =
  | { ok: true; handle: string; actor: string; state: string }
  | { ok: false; error: "invalid" | "lookup" | "unknown" | "send" | "send-failed"; detail?: string };

function federationContext() {
  return federation.createContext(new Request(config.origin + "/"), undefined);
}

function displayHandleOf(actor: { preferredUsername?: unknown; id: URL }): string {
  return `@${actor.preferredUsername?.toString() ?? "?"}@${new URL(actor.id.href).host}`;
}
void displayHandleOf;

/**
 * What she typed, as something to look up: handles (@user@host, user@host,
 * acct:), profile links, and the address of a site or its feed. A slash
 * before any @ makes it a web address ("medium.com/feed/@name"). Feeds are
 * often copied as feed://…, and an app may paste the title along with the link.
 */
export function lookupTarget(raw: string): string | null {
  const trimmed = raw.trim().replace(/^feed:(?:\/\/)?(?=https?:)/i, "").replace(/^feed:\/\//i, "https://");
  const link = /https?:\/\/[^\s<>"]+/i.exec(trimmed)?.[0];
  if (link) return link;
  // a bare site ("example.com", "mastodon.social/@name"): someone's own Publik, or a link without https://
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([/?]\S*)?$/i.test(trimmed)) return `https://${trimmed}`;
  const handle = trimmed.replace(/^@+/, "").replace(/@+$/, "").replace(/^acct:/, "");
  return handle.includes("@") ? handle : null;
}

export async function followHandle(raw: string): Promise<FollowResult> {
  const target = lookupTarget(raw);
  if (!target) return { ok: false, error: "invalid" };

  let ctx;
  try {
    ctx = federationContext();
  } catch (e) {
    return { ok: false, error: "unknown", detail: String(e) };
  }

  let actor;
  try {
    // Authorized fetch: servers like mastodon.social serve actors only to
    // signed requests, so plain lookups return null. Sign with our key.
    const documentLoader = await ctx.getDocumentLoader({ identifier: config.handle });
    actor = await ctx.lookupObject(target, { documentLoader });
  } catch (e) {
    console.error("[follow] lookup threw:", e);
    return { ok: false, error: "unknown", detail: String(e).slice(0, 300) };
  }
  if (!isActor(actor) || actor.id == null) {
    return { ok: false, error: "lookup" };
  }
  const remoteHandle =
    `@${actor.preferredUsername?.toString() ?? "?"}@${new URL(actor.id.href).host}`;

  // a group she runs: she's in it as its host, and joining it too would give her everything twice
  if (ownGroups().some((g) => g.actorUri === actor.id?.href)) return { ok: true, handle: remoteHandle, actor: actor.id.href, state: "accepted" };

  const followId = new URL(`#follow/${newId()}`, ctx.getActorUri(config.handle));
  try {
    await ctx.sendActivity(
      { identifier: config.handle },
      actor,
      new Follow({
        id: followId,
        actor: ctx.getActorUri(config.handle),
        object: actor.id,
      }),
    );
  } catch (e) {
    console.error("[follow] send threw:", e);
    return { ok: false, error: "send", detail: String(e).slice(0, 300) };
  }

  db.prepare(
    `INSERT INTO following (actor_uri, handle, name, state, follow_activity, actor_type, group_private)
     VALUES (?, ?, ?, 'pending', ?, ?, ?)
     ON CONFLICT(actor_uri) DO UPDATE SET
       handle = excluded.handle,
       name = excluded.name,
       follow_activity = excluded.follow_activity,
       actor_type = excluded.actor_type,
       group_private = excluded.group_private`,
  ).run(
    actor.id.href,
    remoteHandle,
    actor.name?.toString() ?? null,
    followId.href,
    actor instanceof Group ? "Group" : null,
    actor instanceof Group && groupIsMembersOnly(actor) ? 1 : 0,
  );
  return { ok: true, handle: remoteHandle, actor: actor.id.href, state: "pending" };
}

export async function unfollowHandle(actorUri: string): Promise<{ ok: boolean; error?: string }> {
  const row = db.prepare("SELECT follow_activity FROM following WHERE actor_uri = ?").get(actorUri) as
    | { follow_activity: string | null }
    | undefined;
  if (row?.follow_activity) {
    try {
      const ctx = federationContext();
      const documentLoader = await ctx.getDocumentLoader({ identifier: config.handle });
      const remoteActor = await ctx.lookupObject(actorUri, { documentLoader });
      if (isActor(remoteActor) && remoteActor.id != null) {
        await ctx.sendActivity(
          { identifier: config.handle },
          remoteActor,
          new Undo({
            id: new URL(`#undo/${newId()}`, ctx.getActorUri(config.handle)),
            actor: ctx.getActorUri(config.handle),
            object: new Follow({ id: new URL(row.follow_activity) }),
          }),
        );
      }
    } catch (e) {
      console.error("unfollow delivery failed:", e);
      // Still drop locally — the follow is locally dead either way.
    }
  }
  removeFollowing(actorUri);
  return { ok: true };
}
