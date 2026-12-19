/**
 * Thread back-fill (2026-12-19, "you don't catch the original yet"): when a
 * reply arrives for a post we've never seen, fetch the parent once — signed,
 * because authorized-fetch servers (mastodon.social & co) serve posts only to
 * authenticated requests — and store it as a context row the stream can
 * thread under.
 */
import { federation } from "@/federation";
import type { Context } from "@fedify/fedify";
import { config } from "@/lib/config";
import { deriveKind, findInboxByObjectUri, upsertInboxItem } from "@/lib/social";
import { getPostByUrl } from "@/lib/posts";

type FedifyContext = Context<unknown>;

export async function backfillParent(context: FedifyContext, parentUri: string): Promise<"stored" | "not-found" | "exists"> {
  if (findInboxByObjectUri(parentUri) || getPostByUrl(parentUri)) return "exists";
  const documentLoader = await context.getDocumentLoader({ identifier: config.handle });
  const parent = await context.lookupObject(parentUri, { documentLoader });
  if (parent == null) {
    console.error("[thread] parent fetch returned null:", parentUri);
    return "not-found";
  }
  const author = await parent
    .getAttribution(context)
    .then((a) => (Array.isArray(a) ? a[0] : a))
    .catch(() => null);
  const authorUri = author?.id?.href ?? parentUri;
  upsertInboxItem({
    activityType: "Create",
    actorUri: authorUri,
    actorName: author?.name?.toString(),
    actorHandle:
      author?.id != null
        ? `@${author?.preferredUsername?.toString() ?? "?"}@${new URL(authorUri).host}`
        : undefined,
    objectUri: parentUri,
    kind: deriveKind({ hasMedia: false, summary: parent.summary != null }),
    summary: parent.summary?.toString() ?? null,
    content: parent.content?.toString() ?? null,
    occurredAt: parent.published?.toString() ?? null,
    objectJson: JSON.stringify(await parent.toJsonLd()),
  });
  return "stored";
}

/** A context for back-fills from routes and maintenance jobs. */
export function maintenanceContext(): FedifyContext {
  return federation.createContext(new Request(config.origin + "/"), undefined);
}

