/**
 * Thread back-fill + media repair (2026-12-19, "you don't catch the original
 * yet" / "no images on followed posts"): when a reply arrives for a post
 * we've never seen, fetch the parent once — signed, because authorized-fetch
 * servers (mastodon.social & co) serve posts only to authenticated requests
 * — and store it as a context row the stream can thread under, media
 * included. Also re-extracts media for rows where extraction failed.
 */
import type { Context } from "@fedify/fedify";
import { federation } from "@/federation";
import { db } from "@/db/client";
import { config } from "@/lib/config";
import { deriveKind, findInboxByObjectUri, upsertInboxItem } from "@/lib/social";
import { getPostByUrl } from "@/lib/posts";

type FedifyContext = Context<unknown>;

/** Avatar URL from an attribution object (icon is usually embedded). */
export function iconUrl(actor: unknown): string | null {
  if (actor == null) return null;
  const icon = (actor as { icon?: unknown }).icon;
  if (icon == null) return null;
  const i = icon as { url?: unknown; href?: unknown };
  if (i.url instanceof URL) return i.url.href;
  if (typeof i.url === "string") return i.url;
  if (Array.isArray(i.url)) {
    const first = i.url.find((u: unknown) => u instanceof URL);
    return first instanceof URL ? first.href : null;
  }
  if (i.href instanceof URL) return i.href.href;
  return null;
}

export type ExtractedMedia = { url: string; type: "image" | "video"; mime: string; alt: string };

/**
 * Media from a stored object JSON (repair + back-fill path). Remote
 * attachments commonly arrive as: {type: Document|Image|Video, url: string,
 * mediaType: "image/…|video/…", name: alt}.
 */
export function mediaFromJson(objectJson: string | null): ExtractedMedia[] {
  if (!objectJson) return [];
  try {
    const obj = JSON.parse(objectJson) as { attachment?: unknown };
    const attachments = Array.isArray(obj.attachment) ? obj.attachment : [];
    const out: ExtractedMedia[] = [];
    for (const a of attachments as { type?: string; url?: unknown; mediaType?: string; name?: string }[]) {
      const url = typeof a.url === "string" ? a.url : null;
      if (url == null) continue;
      const mime = a.mediaType ?? "";
      const type: "image" | "video" =
        mime.startsWith("video/") || a.type === "Video" ? "video" : "image";
      out.push({
        url,
        type,
        mime: mime || (type === "video" ? "video/mp4" : "image/*"),
        alt: a.name ?? "",
      });
    }
    return out;
  } catch {
    return [];
  }
}

/** Re-extract media for arrived rows where extraction failed. */
export function repairMissingMedia(): number {
  const rows = db
    .prepare(
      "SELECT id, object_json FROM inbox_items WHERE media_json IS NULL AND object_json LIKE '%attachment%'",
    )
    .all() as { id: string; object_json: string }[];
  let fixed = 0;
  for (const row of rows) {
    const media = mediaFromJson(row.object_json);
    if (media.length === 0) continue;
    const hasVideo = media.some((m) => m.type === "video");
    db.prepare("UPDATE inbox_items SET media_json = ?, kind = COALESCE(kind, ?) WHERE id = ?").run(
      JSON.stringify(media),
      hasVideo ? "video" : "photo",
      row.id,
    );
    fixed++;
  }
  return fixed;
}

/** A context for back-fills from routes and maintenance jobs. */
export function maintenanceContext(): Context<unknown> {
  return federation.createContext(new Request(config.origin + "/"), undefined);
}

export async function backfillParent(
  context: FedifyContext,
  parentUri: string,
): Promise<"stored" | "not-found" | "exists"> {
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
  const objectJson = JSON.stringify(await parent.toJsonLd());
  const media = mediaFromJson(objectJson);
  upsertInboxItem({
    activityType: "Create",
    actorUri: authorUri,
    actorName: author?.name?.toString(),
    actorAvatar: iconUrl(author),
    actorHandle:
      author?.id != null
        ? `@${author?.preferredUsername?.toString() ?? "?"}@${new URL(authorUri).host}`
        : undefined,
    objectUri: parentUri,
    kind: deriveKind({ hasMedia: media.length > 0, summary: parent.summary != null }),
    summary: parent.summary?.toString() ?? null,
    content: parent.content?.toString() ?? null,
    media,
    occurredAt: parent.published?.toString() ?? null,
    objectJson,
  });
  return "stored";
}
