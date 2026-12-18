/**
 * Subscribe/unsubscribe logic, shared by the /following form (server action)
 * and the diagnostic route (api/follow) so both exercise the same path.
 */
import { Follow, Undo, isActor } from "@fedify/vocab";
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

export async function followHandle(raw: string): Promise<FollowResult> {
  const handle = raw.trim().replace(/^@+/, "").replace(/@+$/, "").replace(/^acct:/, "");
  if (!handle || !handle.includes("@")) return { ok: false, error: "invalid" };

  let ctx;
  try {
    ctx = federationContext();
  } catch (e) {
    return { ok: false, error: "unknown", detail: String(e) };
  }

  let actor;
  try {
    actor = await ctx.lookupObject(handle);
  } catch (e) {
    console.error("[follow] lookup threw:", e);
    return { ok: false, error: "unknown", detail: String(e).slice(0, 300) };
  }
  if (!isActor(actor) || actor.id == null) {
    return { ok: false, error: "lookup" };
  }
  const remoteHandle =
    `@${actor.preferredUsername?.toString() ?? "?"}@${new URL(actor.id.href).host}`;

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
    `INSERT INTO following (actor_uri, handle, name, state, follow_activity)
     VALUES (?, ?, ?, 'pending', ?)
     ON CONFLICT(actor_uri) DO UPDATE SET
       handle = excluded.handle,
       name = excluded.name,
       follow_activity = excluded.follow_activity`,
  ).run(
    actor.id.href,
    remoteHandle,
    actor.name?.toString() ?? null,
    followId.href,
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
      const remoteActor = await ctx.lookupObject(actorUri);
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
