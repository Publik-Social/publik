/**
 * Someone else's article, read inside Publik (/read?uri=…). Built from
 * the copy that arrived in her inbox (a Create, or a boost carrying it), or
 * the one kept when she looked at their page; nothing is fetched on open.
 *
 * Their HTML is untrusted, so it goes through a stricter allowlist than
 * her own articles: text structure, links (new tab, no referrer) and
 * http(s) images only. No classes, styles, iframes or scripts.
 */
import sanitizeHtml from "sanitize-html";
import { db } from "@/db/client";
import { knownPerson } from "@/lib/actor-cards";
import { essayNoteOf } from "@/lib/note-essay";
import { articleOf } from "@/lib/social";
import { stripHtml } from "@/lib/text";

export type RemoteArticleView = {
  objectUri: string;
  title: string;
  url: string;
  image: string | null;
  summary: string | null;
  html: string;
  published: string | null;
  author: { uri: string; name: string | null; handle: string | null; avatar: string | null };
};

export function sanitizeRemoteHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "p", "br", "h2", "h3", "h4", "strong", "em", "s", "u", "code", "pre", "blockquote",
      "ul", "ol", "li", "a", "hr", "figure", "img", "figcaption", "sup", "sub",
    ],
    // target and rel are always overwritten by the transform below
    allowedAttributes: { a: ["href", "target", "rel"], img: ["src", "alt", "title"], ol: ["start"], figure: ["data-size"] },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["https", "http"] },
    allowProtocolRelative: false,
    transformTags: {
      h1: "h2",
      h5: "h4",
      h6: "h4",
      b: "strong",
      i: "em",
      strike: "s",
      del: "s",
      a: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, target: "_blank", rel: "noopener noreferrer nofollow ugc" },
      }),
      // another Publik's image sizes (wide / full); any other value is dropped
      figure: (tagName, attribs) => ({
        tagName,
        attribs: (attribs["data-size"] === "wide" || attribs["data-size"] === "full"
          ? { "data-size": attribs["data-size"] }
          : {}) as Record<string, string>,
      }),
    },
    // a link whose address was refused keeps its text (an <a> without href)
    exclusiveFilter: (frame) => frame.tag === "img" && !/^https?:\/\//.test(frame.attribs.src ?? ""),
  })
    .replace(/<p>\s*<\/p>/g, "")
    .trim();
}

type Row = {
  activity_type: string;
  actor_uri: string;
  actor_name: string | null;
  actor_handle: string | null;
  actor_avatar: string | null;
  object_json: string | null;
};

/** An essay she found on someone's page, which never came to her inbox (lib/remote-profile keeps it). */
function seenOnTheirPage(objectUri: string): Row | null {
  const seen = db.prepare("SELECT actor_uri, object_json FROM remote_objects WHERE object_uri = ?").get(objectUri) as
    | { actor_uri: string; object_json: string }
    | undefined;
  if (!seen) return null;
  const who = knownPerson(seen.actor_uri);
  return { activity_type: "Create", actor_uri: seen.actor_uri, actor_name: who.name, actor_handle: who.handle, actor_avatar: who.avatar, object_json: seen.object_json };
}

export function getRemoteArticle(objectUri: string): RemoteArticleView | null {
  // her inbox copy; the author's own Create is preferred over a boost
  const row = (db
    .prepare(
      `SELECT activity_type, actor_uri, actor_name, actor_handle, actor_avatar, object_json FROM inbox_items
       WHERE object_uri = ? AND object_json IS NOT NULL AND activity_type IN ('Create', 'Announce')
       ORDER BY activity_type = 'Create' DESC LIMIT 1`,
    )
    .get(objectUri) as Row | undefined) ?? seenOnTheirPage(objectUri);
  if (!row?.object_json) return null;
  const card = articleOf(row.object_json);
  if (!card) return null;
  const o = JSON.parse(row.object_json) as Record<string, unknown>;
  const first = (v: unknown, map: unknown): string | null =>
    typeof v === "string" ? v : map && typeof map === "object" ? ((Object.values(map).find((x) => typeof x === "string") as string) ?? null) : null;
  // an essay sent as a Note opens with its title and subtitle; the reader shows those itself
  const note = essayNoteOf(o);
  const html = sanitizeRemoteHtml(note ? note.html : (first(o.content, o.contentMap) ?? ""));
  const summaryHtml = note ? note.summary : first(o.summary, o.summaryMap);
  const attributed = (Array.isArray(o.attributedTo) ? o.attributedTo[0] : o.attributedTo) as unknown;
  const authorUri =
    typeof attributed === "string" ? attributed : (attributed as { id?: unknown } | null)?.id?.toString() ?? row.actor_uri;
  // a boost row describes the booster, not the author
  const own = row.activity_type === "Create" || authorUri === row.actor_uri;
  return {
    objectUri,
    title: card.title,
    url: card.url,
    image: card.image,
    summary: summaryHtml ? stripHtml(summaryHtml) : null,
    html,
    published: typeof o.published === "string" ? o.published : null,
    author: own
      ? { uri: row.actor_uri, name: row.actor_name, handle: row.actor_handle, avatar: row.actor_avatar }
      : { uri: authorUri, name: null, handle: null, avatar: null },
  };
}
