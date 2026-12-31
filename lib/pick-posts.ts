/**
 * Posts for her newsletter (lib/picks): her own, and other people's that she
 * came across in her feed. Only posts that are open to everyone. When someone
 * has said they don't want to be quoted, or want to be asked, their words and
 * pictures stay with them: the newsletter then has their name and a link.
 */
import { readFile } from "node:fs/promises";
import { db } from "@/db/client";
import { isPublicObject } from "@/lib/addressing";
import { readPicture } from "@/lib/blog-feed";
import { commentToQuote, commentUri } from "@/lib/comments";
import { config } from "@/lib/config";
import { storedObjectJson } from "@/lib/interactions";
import { introduction, introductionFace, introductionUri } from "@/lib/introductions";
import { cardHost } from "@/lib/link-card";
import { cardPicture, makeOwnCard } from "@/lib/link-cards";
import { findMedia } from "@/lib/media";
import { episodePath, getPost, type Post } from "@/lib/posts";
import { listPicks, NEXT, type NewPick } from "@/lib/picks";
import { pickLabel, pickView, type Choice, type PickPost } from "@/lib/pick-view";
import { getProfile } from "@/lib/profile";
import { quotedName } from "@/lib/quote-card";
import { quotable, quoteToWrite } from "@/lib/quotes";

const base = () => `${config.origin.replace(/\/$/, "")}/posts/`;

/** Her own picture from this server, someone else's from theirs. */
async function pictureAt(url: string | null | undefined): Promise<Uint8Array | null> {
  if (!url) return null;
  const own = url.replace(config.origin.replace(/\/$/, ""), "").match(/^\/api\/media\/([A-Za-z0-9_-]+)$/)?.[1];
  if (own) {
    const found = findMedia(own);
    return found ? readFile(found.file).catch(() => null) : null;
  }
  return /^https?:\/\//.test(url) ? readPicture(url).catch(() => null) : null;
}

/** A post ready to be picked. Null when it isn't open to everyone, or isn't known here. */
export async function postToPick(uri: string): Promise<NewPick | null> {
  const mine = uri.startsWith(base()) ? getPost(uri.slice(base().length)) : null;
  if (mine && !quotable(mine)) return null;
  const json = mine ? null : (storedObjectJson(uri)?.json ?? null);
  if (!mine && !isPublicObject(json)) return null;
  const known = quoteToWrite(uri);
  if (!known) return null;
  const { card, may } = known;
  const open = mine != null || may === "yes" || may === "unknown";
  const what: PickPost["what"] = mine ? whatOf(mine) : card.title ? "essay" : card.image ? (card.image.video ? "video" : "photo") : "note";
  const [picture, face] = await Promise.all([open ? pictureAt(card.image?.url) : null, mine ? null : pictureAt(card.author.avatar)]);
  return {
    kind: "link",
    url: mine?.episode ? config.origin.replace(/\/$/, "") + episodePath(mine) : card.url,
    title: open && (what === "essay" || what === "episode") ? (card.title ?? "") : "",
    picture,
    face,
    post: {
      uri,
      what,
      mine: mine != null,
      author: card.author.uri,
      name: quotedName(card.author),
      handle: card.author.handle,
      text: open ? card.text : null,
      at: mine ? mine.published_at : publishedAt(json),
      face: false,
    },
  };
}

/** A reader's comment, when they've said it may be in her newsletter. */
export function commentToPick(id: string): NewPick | null {
  const c = commentToQuote(id);
  if (!c) return null;
  const url = `${config.origin.replace(/\/$/, "")}/a/${c.slug}#c-${id}`;
  return { kind: "link", url, title: "", post: { uri: commentUri(id), what: "comment", mine: false, author: "", name: c.name, handle: null, text: c.words, at: c.at, face: false, on: c.title, about: c.quote } };
}

/** "Meet a reader": someone who introduced her, and said yes to being introduced back. */
export function readerToPick(id: string): NewPick | null {
  const it = introduction(id);
  if (it?.state !== "shown" || !it.may_meet) return null;
  return { kind: "link", url: it.url ?? introductionUri(id), title: "", face: introductionFace(id, true), post: { uri: introductionUri(id), what: "reader", mine: false, author: "", name: it.name, handle: null, text: null, at: null, face: false, about: it.about } };
}

const whatOf = (post: Post): PickPost["what"] => (post.episode ? "episode" : post.kind === "article" ? "essay" : post.kind === "photo" || post.kind === "video" ? post.kind : "note");

function publishedAt(json: string | null): string | null {
  try {
    const at = (JSON.parse(json ?? "{}") as { published?: unknown }).published;
    return typeof at === "string" ? at : null;
  } catch {
    return null;
  }
}

/** A link with the title and picture its page has. */
export async function linkToPick(url: string): Promise<NewPick> {
  const card = await makeOwnCard(url);
  const id = card?.image?.match(/^\/api\/card\/([^/]+)$/)?.[1];
  return { kind: "link", url, title: card?.title ?? cardHost(url), picture: id ? cardPicture(id) : null };
}

const OWN = 12;

/** What something she collected is, and whose. */
function collectedFrom(i: ReturnType<typeof listPicks>[number]): string {
  const { by, credit } = pickView(i);
  if (i.post?.what === "reader") return "A reader to introduce";
  return i.post?.what === "comment" ? `${by!.name}, on ${i.post.on}` : (by?.name ?? credit);
}

/** What a new newsletter opens with: what she collected, then what she has posted herself since the last one. */
export function thingsToPick(essayId: string | null): Choice[] {
  const collected = listPicks(NEXT);
  const taken = new Set([...collected, ...(essayId ? listPicks(essayId) : [])].map((i) => i.post?.uri));
  const last = db
    .prepare("SELECT MAX(p.published_at) AS at FROM posts p JOIN letters l ON l.id = p.id WHERE l.newsletter = 1 AND p.id != ?")
    .get(essayId ?? "") as { at: string | null };
  const ids = db
    .prepare(
      `SELECT p.id FROM posts p LEFT JOIN letters l ON l.id = p.id WHERE p.published_at IS NOT NULL AND p.published_at > ? AND p.visibility = 'public' AND p.kind != 'story'
         AND p.in_reply_to IS NULL AND COALESCE(l.newsletter, 0) = 0 AND p.id != ? ORDER BY p.published_at DESC LIMIT ?`,
    )
    .all(last.at ?? "", essayId ?? "", OWN * 2) as { id: string }[];
  const name = getProfile().name;
  const own = ids.flatMap(({ id }): Choice[] => {
    const post = getPost(id);
    if (!post || !quotable(post) || taken.has(base() + id)) return [];
    const picture = post.cover ?? post.media.find((m) => m.media_type === "image") ?? null;
    const view = pickView({ id, kind: "link", url: null, title: post.title ?? "", why: "", quote: "", size: null, picture_width: null, post: { uri: "", what: whatOf(post), mine: true, author: "", name, handle: null, text: post.body, at: post.published_at, face: false } });
    return [{ id: base() + id, collected: false, text: (view.lead?.text ?? "").slice(0, 200), credit: view.credit, picture: picture?.path ?? null }];
  });
  return [
    ...collected.map((i) => ({ id: i.id, collected: true, text: pickView(i).lead?.text.slice(0, 200) ?? pickLabel(i), credit: collectedFrom(i), picture: i.picture_width ? `/api/letter/${i.id}?square` : i.post?.what === "reader" && i.post.face ? `/api/letter/${i.id}?face` : null })),
    ...own.slice(0, OWN),
  ];
}
