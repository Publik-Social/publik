/**
 * Reads the archive Mastodon makes (Preferences, Import and export, Request
 * your archive): outbox.json with everything she posted, and the pictures
 * and clips under media_attachments/.
 *
 * Direct messages, boosts, polls and replies to other people are only
 * counted: the messages are private, and the rest isn't hers alone or
 * makes no sense without the posts around it. Her own threads stay together.
 */
import { isTag, isText, type ChildNode } from "domhandler";
import { parseDocument } from "htmlparser2";
import { openArchive, type Archive } from "@/lib/importing/archive";

const OUTBOX_MAX = 300 * 1024 * 1024;
const PUBLIC = new Set(["https://www.w3.org/ns/activitystreams#Public", "as:Public", "Public"]);

export type MastodonMedia = { name: string | null; alt: string | null; width: number | null; height: number | null; type: string };

export type MastodonPost = {
  /** its address on the old server */
  key: string;
  date: string;
  /** open to anyone there, or for followers */
  open: boolean;
  body: string;
  language: string | null;
  /** it had its pictures behind a warning */
  hidden: boolean;
  /** the post of hers it continues */
  follows: string | null;
  media: MastodonMedia[];
};

export type MastodonFile = {
  archive: Archive;
  posts: MastodonPost[];
  left: { boosts: number; replies: number; polls: number; messages: number };
};

export class NotMastodon extends Error {}

type Json = Record<string, unknown>;
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : value == null ? [] : [value]);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value : null);
const object = (value: unknown): Json | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : null);
const pixels = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null);

/** The post's HTML as the plain text posts have here, with whole links and whole @names. */
export function plainText(html: string, tags: { href: string; name: string }[] = []): string {
  const people = new Map(tags.map((t) => [t.href, t.name]));
  const walk = (nodes: ChildNode[]): string =>
    nodes
      .map((node) => {
        if (isText(node)) return node.data.replace(/\s+/g, " ");
        if (!isTag(node) || node.name === "script" || node.name === "style") return "";
        if (node.name === "br") return "\n";
        const inner = walk(node.children);
        if (node.name === "a") {
          const kind = ` ${node.attribs.class ?? ""} `;
          const href = node.attribs.href ?? "";
          if (/ mention /.test(kind) || /^[@#]/.test(inner)) return people.get(href) ?? inner;
          // the words of a link are its address, shortened
          return /^https?:\/\//.test(href) ? href : inner;
        }
        if (node.name === "li") return `- ${inner.trim()}\n`;
        return /^(p|div|blockquote|ul|ol|pre|h[1-6])$/.test(node.name) ? `${inner.trim()}\n\n` : inner;
      })
      .join("");
  return walk(parseDocument(html).children as ChildNode[]).replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function readMedia(value: unknown, files: Map<string, string>): MastodonMedia[] {
  return list(value).flatMap((raw) => {
    const a = object(raw);
    if (!a) return [];
    // "/media_attachments/files/…", sometimes with the server's name or a folder in front
    const at = /media_attachments\/.+$/.exec(text(a.url) ?? "")?.[0];
    return [
      {
        name: (at && files.get(at)) ?? null,
        alt: text(a.name),
        width: pixels(a.width),
        height: pixels(a.height),
        type: text(a.mediaType) ?? "",
      },
    ];
  });
}

export async function readMastodon(file: string): Promise<MastodonFile> {
  let archive: Archive;
  let outbox: Json | null;
  try {
    archive = await openArchive(file);
    const found = archive.files.find((f) => /(^|\/)outbox\.json$/.test(f.name) && !f.name.startsWith("__MACOSX/"));
    if (!found) throw new Error("no outbox.json");
    outbox = object(JSON.parse((await archive.read(found.name, OUTBOX_MAX)).toString("utf8")));
  } catch (error) {
    throw new NotMastodon(String(error));
  }
  if (!outbox || !Array.isArray(outbox.orderedItems)) throw new NotMastodon("no posts in outbox.json");

  const files = new Map<string, string>();
  for (const f of archive.files) {
    const at = /media_attachments\/.+$/.exec(f.name)?.[0];
    if (at && !f.name.startsWith("__MACOSX/")) files.set(at, f.name);
  }

  const out: MastodonFile = { archive, posts: [], left: { boosts: 0, replies: 0, polls: 0, messages: 0 } };
  const kept = new Set<string>();
  const items = outbox.orderedItems
    .map((raw) => object(raw))
    .filter((a): a is Json => a != null)
    // oldest first, so the start of a thread is known before what follows it
    .sort((a, b) => String(a.published ?? "").localeCompare(String(b.published ?? "")));
  for (const activity of items) {
    if (activity.type === "Announce") {
      out.left.boosts++;
      continue;
    }
    const note = object(activity.object);
    if (activity.type !== "Create" || !note) continue;
    const key = text(note.id);
    const time = Date.parse(text(note.published) ?? text(activity.published) ?? "");
    if (!key || !Number.isFinite(time) || kept.has(key)) continue;
    const to = [...list(note.to ?? activity.to), ...list(note.cc ?? activity.cc)].map(String);
    const open = to.some((t) => PUBLIC.has(t));
    // for followers only when it says so: anything else counts as a message
    if (!open && !to.some((t) => /\/followers$|\/collections\/followers$/.test(t))) {
      out.left.messages++;
      continue;
    }
    const follows = text(note.inReplyTo);
    if (follows && !kept.has(follows)) {
      out.left.replies++;
      continue;
    }
    if (note.type === "Question") {
      out.left.polls++;
      continue;
    }
    const tags = list(note.tag).flatMap((raw) => {
      const t = object(raw);
      return t?.type === "Mention" && text(t.href) && text(t.name) ? [{ href: String(t.href), name: String(t.name) }] : [];
    });
    const media = readMedia(note.attachment, files);
    const warning = text(note.summary);
    const words = plainText(text(note.content) ?? "", tags);
    kept.add(key);
    out.posts.push({
      key,
      date: new Date(time).toISOString(),
      open,
      // there are no warnings to click past here, so it is the first line
      body: [warning, words].filter(Boolean).join("\n\n"),
      language: Object.keys(object(note.contentMap) ?? {})[0] ?? null,
      hidden: note.sensitive === true && media.length > 0,
      follows,
      media,
    });
  }
  return out;
}
