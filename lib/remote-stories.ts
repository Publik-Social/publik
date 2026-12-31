/**
 * Stories from the Publik people she follows. Every few minutes (on a
 * home visit, in the background) her server asks each followed actor
 * that advertises a stories collection in `streams`, signing as her.
 * Their server answers only because she follows them. Live stories are
 * kept in remote_stories. Their media is served to her browser through
 * /api/story-media, which re-signs the fetch, because the origin only
 * hands story media to a follower's signed request.
 *
 * Mastodon & co. advertise no stories collection: nothing extra is
 * fetched for them beyond their (already cached) actor document.
 */
import { db } from "@/db/client";
import { config } from "@/lib/config";
import { getSetting, setSetting } from "@/lib/settings";
import { safeUrl } from "@/lib/people-href";
import { stripHtml } from "@/lib/text";
import { parseStoryStyle, type StoryStyle } from "@/lib/story-style";

export type RemoteStoryMedia = { url: string; media_type: "image" | "video"; mime: string; alt_text: string | null };
export type RemoteStoryGroup = {
  actorUri: string;
  name: string;
  handle: string;
  avatar: string | null;
  stories: { id: string; body: string; published_at: string; expires_at: string; media: RemoteStoryMedia[]; style: StoryStyle | null }[];
};

export type StoriesDeps = { load: (url: string) => Promise<unknown> };

async function defaultDeps(): Promise<StoriesDeps> {
  const { federation } = await import("@/federation");
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  const documentLoader = await ctx.getDocumentLoader({ identifier: config.handle });
  return { load: async (url) => (await documentLoader(url)).document };
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);
const idOf = (v: unknown) => (typeof v === "string" ? safeUrl(v) : isObj(v) ? safeUrl(v.id) : null);
const urlOf = (v: unknown): string | null => {
  for (const x of arr(v)) {
    const u = typeof x === "string" ? safeUrl(x) : isObj(x) ? (safeUrl(x.href) ?? urlOf(x.url)) : null;
    if (u) return u;
  }
  return null;
};

/** A Publik story's look, sent as data-publik-story on its paragraph; validated, never trusted. */
export function styleFromContent(html: string): StoryStyle | null {
  const m = /data-publik-story="([^"]*)"/.exec(html);
  if (!m) return null;
  return parseStoryStyle(m[1].replace(/&quot;/g, '"').replace(/&#34;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"));
}

/** the stories collection an actor advertises, on the actor's own host only */
export function storiesCollectionOf(actor: Json): string | null {
  const actorId = idOf(actor.id);
  if (!actorId) return null;
  const host = new URL(actorId).host;
  for (const s of arr(actor.streams)) {
    const u = idOf(s);
    if (u && new URL(u).host === host && /\/stories\/?$/.test(new URL(u).pathname)) return u;
  }
  return null;
}

export type RefreshReport = { checked: number; withStories: number; stories: number; failed: number };

/** Fetch the live stories of everyone she follows (accepted) that offers them. */
export async function refreshRemoteStories(deps?: StoriesDeps, now = new Date()): Promise<RefreshReport> {
  const followed = (db.prepare("SELECT actor_uri FROM following WHERE state = 'accepted'").all() as { actor_uri: string }[]).map(
    (r) => String(r.actor_uri),
  );
  // unfollowed people's stories go at once
  const keep = new Set(followed);
  for (const { actor_uri } of db.prepare("SELECT DISTINCT actor_uri FROM remote_stories").all() as { actor_uri: string }[]) {
    if (!keep.has(String(actor_uri))) db.prepare("DELETE FROM remote_stories WHERE actor_uri = ?").run(actor_uri);
  }
  const report: RefreshReport = { checked: 0, withStories: 0, stories: 0, failed: 0 };
  if (followed.length === 0) return report;
  const d = deps ?? (await defaultDeps());
  const fetchedAt = now.toISOString();

  await Promise.all(
    followed.map(async (actorUri) => {
      report.checked++;
      try {
        const actor = await d.load(actorUri);
        if (!isObj(actor) || idOf(actor.id) !== actorUri) throw new Error("actor id mismatch");
        const collection = storiesCollectionOf(actor);
        if (!collection) {
          db.prepare("DELETE FROM remote_stories WHERE actor_uri = ?").run(actorUri);
          return;
        }
        const doc = await d.load(collection);
        const items = isObj(doc) ? arr(doc.orderedItems ?? doc.items) : [];
        const host = new URL(actorUri).host;
        const handle = `@${typeof actor.preferredUsername === "string" ? actor.preferredUsername : "unknown"}@${host}`;
        const name = stripHtml(typeof actor.name === "string" ? actor.name : "") || handle;
        const avatar = urlOf(actor.icon);
        const rows = items.flatMap((item) => {
          if (!isObj(item)) return [];
          const id = idOf(item.id);
          const expires = typeof item.endTime === "string" ? item.endTime : null;
          const attributed = idOf(arr(item.attributedTo)[0]);
          // only the actor's own, unexpired stories, hosted on their server
          if (!id || new URL(id).host !== host || attributed !== actorUri || !expires || Date.parse(expires) <= now.getTime()) return [];
          const media: RemoteStoryMedia[] = arr(item.attachment).flatMap((a) => {
            if (!isObj(a)) return [];
            const url = urlOf(a.url);
            if (!url || new URL(url).host !== host) return [];
            const mime = typeof a.mediaType === "string" ? a.mediaType : "";
            const video = a.type === "Video" || mime.startsWith("video/");
            return [{ url, media_type: video ? "video" : "image", mime: mime || (video ? "video/mp4" : "image/*"), alt_text: typeof a.name === "string" ? a.name : null } as RemoteStoryMedia];
          });
          const published = typeof item.published === "string" ? item.published : fetchedAt;
          const content = typeof item.content === "string" ? item.content : "";
          return [{ id, body: stripHtml(content), media, published, expires, style: styleFromContent(content) }];
        });
        db.exec("BEGIN");
        try {
          db.prepare("DELETE FROM remote_stories WHERE actor_uri = ?").run(actorUri);
          const ins = db.prepare(
            `INSERT OR REPLACE INTO remote_stories (object_uri, actor_uri, actor_name, actor_handle, actor_avatar, body, media_json, published_at, expires_at, fetched_at, style)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          );
          for (const r of rows)
            ins.run(r.id, actorUri, name, handle, avatar, r.body, JSON.stringify(r.media), r.published, r.expires, fetchedAt, r.style ? JSON.stringify(r.style) : null);
          db.exec("COMMIT");
        } catch (e) {
          db.exec("ROLLBACK");
          throw e;
        }
        report.withStories++;
        report.stories += rows.length;
      } catch (e) {
        // keep whatever we had; it expires on its own
        report.failed++;
        console.warn("[stories] refresh failed for", actorUri, String(e).slice(0, 160));
      }
    }),
  );
  return report;
}

const REFRESH_EVERY_MS = 5 * 60_000;
let running = false;

/** Fire-and-forget refresh from a page visit, at most every 5 minutes. */
export function maybeRefreshRemoteStories(): void {
  const last = Date.parse(getSetting("remote_stories_at") ?? "");
  if (running || (Number.isFinite(last) && Date.now() - last < REFRESH_EVERY_MS)) return;
  running = true;
  setSetting("remote_stories_at", new Date().toISOString());
  refreshRemoteStories()
    .catch((e) => console.warn("[stories] refresh failed:", e))
    .finally(() => {
      running = false;
    });
}

/** Live stories grouped per person, oldest story first; people by newest story. */
export function remoteStoryGroups(now = new Date()): RemoteStoryGroup[] {
  const rows = db
    .prepare(
      `SELECT object_uri, actor_uri, actor_name, actor_handle, actor_avatar, body, media_json, published_at, expires_at, style
       FROM remote_stories WHERE expires_at > ? AND actor_uri NOT IN (SELECT actor_uri FROM muted_people) ORDER BY published_at ASC`,
    )
    .all(now.toISOString()) as Record<string, string>[];
  const groups = new Map<string, RemoteStoryGroup>();
  for (const r of rows) {
    const g =
      groups.get(r.actor_uri) ??
      ({ actorUri: String(r.actor_uri), name: String(r.actor_name ?? r.actor_handle), handle: String(r.actor_handle ?? ""), avatar: r.actor_avatar ?? null, stories: [] } as RemoteStoryGroup);
    g.stories.push({
      id: String(r.object_uri),
      body: String(r.body ?? ""),
      published_at: String(r.published_at),
      expires_at: String(r.expires_at),
      style: parseStoryStyle(r.style ?? null),
      media: (JSON.parse(String(r.media_json)) as RemoteStoryMedia[]).map((m) => ({
        ...m,
        // her browser can't sign; this route fetches it signed as her
        url: `/api/story-media?u=${encodeURIComponent(m.url)}`,
      })),
    });
    groups.set(g.actorUri, g);
  }
  return [...groups.values()].sort((a, b) =>
    b.stories[b.stories.length - 1].published_at.localeCompare(a.stories[a.stories.length - 1].published_at),
  );
}

/** Only URLs that a stored, live story actually references may be proxied (no open proxy / SSRF). */
export function isKnownStoryMedia(url: string, now = new Date()): boolean {
  const rows = db
    .prepare("SELECT media_json FROM remote_stories WHERE expires_at > ?")
    .all(now.toISOString()) as { media_json: string }[];
  return rows.some((r) => (JSON.parse(r.media_json) as RemoteStoryMedia[]).some((m) => m.url === url));
}

/** Their Delete for one of their stories: drop our copy, only if that actor posted it. */
export function deleteRemoteStory(objectUri: string, actorUri: string): void {
  db.prepare("DELETE FROM remote_stories WHERE object_uri = ? AND actor_uri = ?").run(objectUri, actorUri);
}
