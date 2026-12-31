/**
 * Search, over what this Publik already has. Nothing is asked of other
 * servers, and no index is kept: a second copy of every text would have to
 * forget things exactly when the posts do. Reading through them takes
 * milliseconds at the size of one person's Publik.
 *
 * Visitors search only what they can already open on her page: the same
 * rules as listPostsPaged's `visitor`, and of an essay for supporters only
 * its opening.
 */
import { db } from "@/db/client";
import { listBlogs } from "@/lib/blogs";
import { listFollowers } from "@/lib/followers";
import { myGroups } from "@/lib/joined-groups";
import { episodePath, getPost, type Post } from "@/lib/posts";
import { marked, matches, type Part, type Word } from "@/lib/search-words";
import { listFollowing } from "@/lib/social";

export const OWN_SHOWN = 50;

export type Found = {
  post: Post;
  href: string;
  /** when it was published; for a draft, when she started it */
  at: string;
  /** where it stands when it isn't simply out */
  state: "draft" | "archived" | null;
  title: Part[] | null;
  /** a stretch of its text around the first word found */
  text: Part[];
};

type Row = { id: string; title: string | null; subtitle: string | null; body: string; rest_html: string | null; published_at: string | null; archived_at: string | null; created_at: string; alts: string | null };

/** Her posts and essays with all the words, newest first. `more`: there are older ones too. */
export function searchOwn(words: Word[], { visitor }: { visitor: boolean }): { found: Found[]; more: boolean } {
  if (words.length === 0) return { found: [], more: false };
  const rows = db
    .prepare(
      `SELECT id, title, subtitle, body, rest_html, published_at, archived_at, created_at,
              (SELECT group_concat(alt_text, ' ') FROM media m WHERE m.post_id = p.id) AS alts
         FROM posts p
        WHERE kind != 'story' ${visitor ? "AND visibility = 'public' AND published_at IS NOT NULL AND to_group IS NULL AND archived_at IS NULL" : ""}
        ORDER BY COALESCE(published_at, created_at) DESC, id DESC`,
    )
    .iterate() as Iterable<Row>;
  const found: Found[] = [];
  for (const r of rows) {
    // what follows an essay's opening, the pictures there included, is not for visitors to find
    const closed = visitor && r.rest_html != null;
    const rest = r.rest_html && !visitor ? r.rest_html.replace(/<[^>]+>/g, " ") : "";
    const text = [r.subtitle, r.body, rest].filter(Boolean).join("\n");
    const alts = closed ? null : r.alts;
    if (!matches([r.title, text, alts].filter(Boolean).join("\n"), words)) continue;
    if (found.length === OWN_SHOWN) return { found, more: true };
    const post = getPost(r.id)!;
    const inText = words.some((w) => matches(text, [w]));
    const state = r.archived_at ? "archived" : r.published_at ? null : "draft";
    found.push({
      post,
      href: state === "draft" && post.kind === "article" ? `/write/${r.id}` : state === null && post.full_article && post.slug ? `/a/${post.slug}` : ((state === null && episodePath(post)) || `/posts/${r.id}`),
      at: r.published_at ?? r.created_at,
      state,
      title: r.title ? marked(r.title, words) : null,
      // found only in a picture's description: show that
      text: marked(inText || !alts || !words.some((w) => matches(alts, [w])) ? text : alts, words, 220),
    });
  }
  return { found, more: false };
}

export type FoundPerson = { uri: string; handle: string | null; name: string | null; avatar: string | null; note: string; link: string | null };

/** People she follows, her followers, and her groups and blogs, by name or address. */
export function searchPeople(words: Word[]): FoundPerson[] {
  const out = new Map<string, FoundPerson>();
  const fits = (...texts: (string | null)[]) => matches(texts.filter(Boolean).join(" "), words);
  for (const g of myGroups()) if (fits(g.name, g.handle)) out.set(g.actorUri, { uri: g.actorUri, handle: g.handle, name: g.name, avatar: null, note: "Group", link: null });
  for (const p of listFollowing()) {
    if (!out.has(p.actor_uri) && fits(p.name, p.handle)) out.set(p.actor_uri, { uri: p.actor_uri, handle: p.handle, name: p.name, avatar: p.avatar ?? null, note: p.state === "accepted" ? "You follow" : "Requested", link: null });
  }
  for (const f of listFollowers()) {
    const known = out.get(f.actor_uri);
    if (known) {
      if (known.note === "You follow") known.note = "You follow each other";
    } else if (fits(f.name, f.handle)) out.set(f.actor_uri, { uri: f.actor_uri, handle: f.handle, name: f.name, avatar: f.avatar, note: "Follows you", link: null });
  }
  for (const b of listBlogs()) if (fits(b.name, b.site_url)) out.set(b.id, { uri: b.site_url, handle: null, name: b.name, avatar: b.image, note: "Blog", link: b.site_url });
  return [...out.values()].slice(0, 30);
}
