import { PUBLIC_COLLECTION, Update } from "@fedify/vocab";
import { federation } from "@/federation";
import { config } from "@/lib/config";

/** Tell followers' servers that her name, picture, links or approval setting changed. Best effort. */
export async function sendProfileUpdate(): Promise<void> {
  try {
    const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
    const person = await ctx.getActor(config.handle);
    if (person) {
      const me = ctx.getActorUri(config.handle);
      await ctx.sendActivity(
        { identifier: config.handle },
        "followers",
        new Update({
          id: new URL(`#update-profile-${Date.now()}`, me),
          actor: me,
          to: PUBLIC_COLLECTION,
          ccs: [ctx.getFollowersUri(config.handle)],
          object: person,
        }),
        { preferSharedInbox: true },
      );
    }
  } catch (error) {
    console.error("[profile] update delivery failed (continuing):", error);
  }
}
