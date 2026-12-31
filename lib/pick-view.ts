/**
 * What a pick says, and how loudly: the same on the page, in the email and in
 * the editor. A post is shown as what it is (a photo, a note, someone's words
 * with their face), a link as its title or a line from it. Safe for the browser.
 */
import { cardHost } from "@/lib/link-card";
import type { Size } from "@/lib/pick-size";

/** A post, as it was when she picked it. */
export type PickPost = {
  uri: string;
  /** a comment is a reader's on one of her essays; a reader is somebody who introduced her */
  what: "note" | "photo" | "video" | "essay" | "episode" | "comment" | "reader";
  /** hers, and not someone else's */
  mine: boolean;
  /** the writer's address: only they can take it away again */
  author: string;
  name: string;
  handle: string | null;
  /** its words; null when its writer wants to be asked before anyone quotes them */
  text: string | null;
  at: string | null;
  /** its writer's picture is kept with it */
  face: boolean;
  /** a comment: the essay and the words it's about; a reader: who they are */
  on?: string;
  about?: string;
};

export type Pick = {
  id: string;
  kind: "link" | "heading";
  url: string | null;
  title: string;
  why: string;
  /** a line from what's behind the link, shown instead of its title */
  quote: string;
  size: Size | null;
  picture_width: number | null;
  post: PickPost | null;
};

/** Something to pick from: collected earlier, or a post of her own. */
export type Choice = { id: string; collected: boolean; text: string; credit: string; picture: string | null };

/** quote: italics. big: large letters. title: like a headline. text: to read. */
export type Lead = { text: string; as: "quote" | "big" | "title" | "text" };
export type Shown = {
  lead: Lead | null;
  /** under it, quieter: an essay's subtitle */
  under: string;
  /** where it's from: a site, or whose post */
  credit: string;
  /** someone else's post: their name and face come first */
  by: { name: string; from: string; face: boolean } | null;
  /** a reader's own: a comment is their words first, "Meet a reader" is their face and hers */
  reader?: "comment" | "meet";
  /** what it is, before it */
  over?: string;
  /** a comment: the words it's about */
  marked?: string;
};

const WHAT = { note: "A note", photo: "A photo", video: "A video", essay: "An essay", episode: "An episode", comment: "A comment", reader: "A reader" };
/** a caption this short is a headline; a note this short is worth large letters */
const HEADLINE = 90;
const BIG = 240;

const day = (iso: string | null) => (iso && !Number.isNaN(Date.parse(iso)) ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }) : null);
const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

export function pickView(item: Pick): Shown {
  const { post, quote } = item;
  if (!post) {
    const host = cardHost(item.url ?? "");
    return { lead: quote ? { text: `“${quote.replace(/^["“”]+|["“”]+$/g, "")}”`, as: "quote" } : { text: item.title || host, as: "title" }, under: "", credit: host, by: null };
  }
  if (post.what === "comment") return { reader: "comment", over: `A comment on ${post.on}`, marked: post.about && post.about.length <= 200 ? post.about : "", lead: { text: post.text ?? "", as: (post.text ?? "").length <= BIG ? "big" : "text" }, under: "", credit: "", by: { name: post.name, from: "", face: false } };
  if (post.what === "reader") return { reader: "meet", over: "Meet a reader", lead: null, under: "", credit: item.url ? cardHost(item.url) : "", by: { name: post.name, from: post.about ?? "", face: post.face } };
  const titled = post.what === "essay" || post.what === "episode";
  const words = post.text ?? "";
  const lead: Lead | null = titled && item.title ? { text: item.title, as: "title" } : !words ? null : { text: words, as: post.what === "note" ? (words.length <= BIG ? "big" : "text") : words.length <= HEADLINE && !words.includes("\n") ? "title" : "text" };
  const when = day(post.at);
  const server = post.handle?.split("@").filter(Boolean).pop() ?? null;
  return {
    lead,
    under: titled ? words.replace(/\s+/g, " ") : "",
    credit: post.mine ? [`${WHAT[post.what]} by ${firstName(post.name)}`, when].filter(Boolean).join(", ") : lead ? "" : `${WHAT[post.what]} to read there`,
    by: post.mine ? null : { name: post.name, from: [server, when].filter(Boolean).join(" · "), face: post.face },
  };
}

/** One line for it, where there is only room for that. */
export const pickLabel = (item: Pick): string => item.title || item.quote || item.post?.text?.replace(/\s+/g, " ").slice(0, 80) || (item.post?.what === "reader" && item.post.name) || (item.post ? `${WHAT[item.post.what]} by ${item.post.name}` : cardHost(item.url ?? ""));
