/**
 * Blogs, newsletters and other sites she follows through their feed (RSS or
 * Atom), for writers who aren't on Publik or the fediverse. Their posts sit
 * in the feed among everyone else's and open on their own site: there is
 * nobody at the other end to like, answer or repost to.
 *
 * Kept apart from inbox_items on purpose: these never arrived from a person,
 * so nothing that works on people (threads, activity, muting) should meet them.
 */
import { db, newId, setUpTables } from "@/db/client";
import { findFeed, readFeed, type Feed, type FeedEntry, type FeedMarks } from "@/lib/blog-feed";
import { lookupTarget } from "@/lib/follow";
import { makeSiteIcon } from "@/lib/site-icon";
import type { FollowingItem } from "@/lib/social";

setUpTables(() => {
  db.exec(`
CREATE TABLE IF NOT EXISTS blogs (
  id           TEXT PRIMARY KEY,
  feed_url     TEXT NOT NULL UNIQUE,
  site_url     TEXT NOT NULL,
  name         TEXT NOT NULL,
  image        TEXT,
  etag         TEXT,
  modified     TEXT,
  followed_at  TEXT NOT NULL,
  -- when its feed was last read, when to ask again, and how often in a row it didn't answer
  read_at      TEXT NOT NULL,
  next_at      TEXT NOT NULL,
  failures     INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS blog_posts (
  blog_id      TEXT NOT NULL REFERENCES blogs(id) ON DELETE CASCADE,
  key          TEXT NOT NULL,
  url          TEXT NOT NULL,
  title        TEXT,
  text         TEXT,
  image        TEXT,
  -- its place in the feed: when it was published, but never before she could have seen it
  at           TEXT NOT NULL,
  PRIMARY KEY (blog_id, key)
);
CREATE INDEX IF NOT EXISTS blog_posts_at ON blog_posts(blog_id, at DESC);
`);
  // its site's icon as an avatar (lib/site-icon), and when it was last looked for
  if (!(db.prepare("PRAGMA table_info(blogs)").all() as { name: string }[]).some((c) => c.name === "icon")) {
    db.exec("ALTER TABLE blogs ADD COLUMN icon BLOB; ALTER TABLE blogs ADD COLUMN icon_at TEXT;");
  }
});

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** how often a feed is asked, and the longest wait after it keeps failing */
const EVERY = HOUR;
const SLOWEST = DAY;
/** feeds asked in one round of the clock, side by side */
const AT_ONCE = 5;
/** posts kept per blog; more than MAX_ENTRIES, so one that is dropped isn't read in again */
const KEPT = 100;
/** in Following: posts from before she followed, the most from one blog, and from all of them */
const FROM_BEFORE = 5;
const PER_BLOG = 20;
const IN_ALL = 80;

/** an icon is looked for again after this long; sooner when there was none */
const ICON_KEPT = 30 * DAY;
const NO_ICON = 2 * DAY;
const ICON_WAIT = 4_000;

/** the avatar's address, new each time the icon is; until it was looked for, the picture its feed has */
const PICTURE = "CASE WHEN b.icon IS NOT NULL THEN '/api/blog-icon/' || b.id || '?' || b.icon_at WHEN b.icon_at IS NULL THEN b.image END";

const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");

export type Blog = {
  id: string;
  name: string;
  site_url: string;
  feed_url: string;
  image: string | null;
  followed_at: string;
  read_at: string;
  failures: number;
  /** its newest post */
  latest: { title: string | null; at: string } | null;
};

export function listBlogs(): Blog[] {
  const rows = db
    .prepare(
      `SELECT b.id, b.name, b.site_url, b.feed_url, ${PICTURE} AS image, b.followed_at, b.read_at, b.failures, p.title AS latest_title, p.at AS latest_at
         FROM blogs b LEFT JOIN blog_posts p ON p.rowid = (SELECT rowid FROM blog_posts WHERE blog_id = b.id ORDER BY at DESC, rowid LIMIT 1)
        ORDER BY b.followed_at DESC, b.rowid DESC`,
    )
    .all() as (Omit<Blog, "latest"> & { latest_title: string | null; latest_at: string | null })[];
  return rows.map(({ latest_title, latest_at, ...b }) => ({ ...b, latest: latest_at ? { title: latest_title, at: latest_at } : null }));
}

/** How a blog stands in for a person where the feed asks who a post is by. */
export const blogActor = (id: string) => `blog:${id}`;

/** Its posts as rows for Following (lib/social, listStreamThreaded). */
export function blogRows(): FollowingItem[] {
  const rows = db
    .prepare(
      `SELECT * FROM (
         SELECT p.blog_id, p.key, p.url, p.title, p.text, p.image, p.at, b.name, b.site_url, ${PICTURE} AS picture, b.followed_at,
                ROW_NUMBER() OVER (PARTITION BY p.blog_id ORDER BY p.at DESC, p.rowid) AS nth
           FROM blog_posts p JOIN blogs b ON b.id = p.blog_id)
        WHERE nth <= ${PER_BLOG} AND (nth <= ${FROM_BEFORE} OR at >= followed_at)
        ORDER BY at DESC LIMIT ${IN_ALL}`,
    )
    .all() as BlogPostRow[];
  return rows.map(asFeedRow);
}

/** Every post kept that fits a condition on one value, also those too old for the feed (lib/feed-search). */
export function listBlogPosts(condition: string, value: string): FollowingItem[] {
  const rows = db
    .prepare(
      `SELECT p.blog_id, p.key, p.url, p.title, p.text, p.image, p.at, b.name, b.site_url, ${PICTURE} AS picture
         FROM blog_posts p JOIN blogs b ON b.id = p.blog_id
        WHERE ${condition} ORDER BY p.at DESC LIMIT ${IN_ALL}`,
    )
    .all(value) as BlogPostRow[];
  return rows.map(asFeedRow);
}

type BlogPostRow = Pick<FeedEntry, "key" | "url" | "title" | "text" | "image"> & { blog_id: string; at: string; name: string; site_url: string; picture: string | null };

function asFeedRow(r: BlogPostRow): FollowingItem {
  return {
    id: `blog:${r.blog_id}:${r.key}`,
    activity_type: "Create",
    actor_uri: blogActor(r.blog_id),
    actor_name: r.name,
    actor_avatar: r.picture,
    actor_handle: null,
    // no object to like, answer or repost: the post is a page on their site
    object_uri: null,
    kind: r.title ? "article" : "note",
    summary: null,
    content: r.text,
    media_json: null,
    in_reply_to: null,
    is_mention: 0,
    direct: 0,
    occurred_at: r.at,
    read_at: null,
    article: r.title ? { title: r.title, url: r.url, image: r.image } : null,
    blog: { id: r.blog_id, site: r.site_url, url: r.url },
  };
}

/**
 * Where a post found just now goes in the feed. The hours between a post and
 * our reading of it would put it below what she has already seen, so it counts
 * from the last reading. One that is much older was brought back, not written now.
 */
function placeFor(published: string | null, lastRead: string | null, now: string): string {
  if (!published) return now;
  if (published > now) return now;
  if (!lastRead || published >= lastRead) return published;
  return Date.parse(lastRead) - Date.parse(published) > 2 * DAY ? published : lastRead;
}

function savePosts(blogId: string, feed: Feed, lastRead: string | null, now: string): void {
  const known = db.prepare("SELECT 1 FROM blog_posts WHERE blog_id = ? AND url = ? AND title IS ? AND key != ?");
  const save = db.prepare(
    `INSERT INTO blog_posts (blog_id, key, url, title, text, image, at) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(blog_id, key) DO UPDATE SET url = excluded.url, title = excluded.title, text = excluded.text, image = excluded.image`,
  );
  for (const e of feed.entries) {
    // a site that moved to another system gives its old posts new keys
    if (known.get(blogId, e.url, e.title, e.key)) continue;
    // a post without a date: with the first reading there's no telling how old it is
    const at = !e.published && !lastRead ? iso(Date.parse(now) - DAY) : placeFor(e.published, lastRead, now);
    save.run(blogId, e.key, e.url, e.title, e.text, e.image, at);
  }
  db.prepare("DELETE FROM blog_posts WHERE blog_id = ? AND rowid NOT IN (SELECT rowid FROM blog_posts WHERE blog_id = ? ORDER BY at DESC, rowid LIMIT ?)").run(blogId, blogId, KEPT);
}

export type FollowBlogResult = { ok: true; id: string } | { ok: false; error: "none" | "silent" };

/** Follow the blog at an address she typed: its front page, one of its posts, or the feed itself. */
export async function followBlog(raw: string): Promise<FollowBlogResult> {
  const target = lookupTarget(raw);
  if (!target || !/^https?:\/\//i.test(target)) return { ok: false, error: "none" };
  const found = await findFeed(target);
  if (typeof found === "string") return { ok: false, error: found };
  const existing = db.prepare("SELECT id FROM blogs WHERE feed_url = ?").get(found.feedUrl) as { id: string } | undefined;
  if (existing) return { ok: true, id: existing.id };
  const id = newId();
  const now = Date.now();
  const site = found.feed.site ?? new URL(found.feedUrl).origin;
  db.prepare(
    `INSERT INTO blogs (id, feed_url, site_url, name, image, etag, modified, followed_at, read_at, next_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, found.feedUrl, site, found.feed.title ?? new URL(site).host, found.feed.image, found.marks.etag, found.marks.modified, iso(now), iso(now), iso(now + EVERY));
  savePosts(id, found.feed, null, iso(now));
  // her page waits for the avatar, but not long: a slow one shows the next time
  await Promise.race([findIcon({ id, site_url: site, image: found.feed.image }), new Promise((done) => setTimeout(done, ICON_WAIT))]);
  return { ok: true, id };
}

export function unfollowBlog(id: string): void {
  db.prepare("DELETE FROM blogs WHERE id = ?").run(id);
}

async function findIcon(blog: { id: string; site_url: string; image: string | null }): Promise<void> {
  const icon = await makeSiteIcon(blog.site_url, blog.image).catch(() => null);
  // one that can't be had just now doesn't take away the one there is
  db.prepare("UPDATE blogs SET icon = COALESCE(?, icon), icon_at = ? WHERE id = ?").run(icon, iso(Date.now()), blog.id);
}

export function blogIcon(id: string): Uint8Array | null {
  const row = db.prepare("SELECT icon FROM blogs WHERE id = ?").get(id) as { icon: Uint8Array | null } | undefined;
  return row?.icon ?? null;
}

/** Icons for blogs that have none yet, and now and then a fresh one (lib/clock). */
async function refreshIcons(): Promise<void> {
  const now = Date.now();
  const due = db
    .prepare("SELECT id, site_url, image FROM blogs WHERE icon_at IS NULL OR icon_at < CASE WHEN icon IS NULL THEN ? ELSE ? END LIMIT ?")
    .all(iso(now - NO_ICON), iso(now - ICON_KEPT), AT_ONCE) as { id: string; site_url: string; image: string | null }[];
  await Promise.all(due.map(findIcon));
}

/** Read the feeds whose hour is up (lib/clock). One that doesn't answer is asked less and less, down to once a day. */
export async function refreshBlogs(): Promise<void> {
  const due = db.prepare("SELECT id, feed_url, etag, modified, read_at, failures FROM blogs WHERE next_at <= ? ORDER BY next_at LIMIT ?").all(iso(Date.now()), AT_ONCE) as (FeedMarks & {
    id: string;
    feed_url: string;
    read_at: string;
    failures: number;
  })[];
  await Promise.all(
    due.map(async (blog) => {
      try {
        const got = await readFeed(blog.feed_url, { etag: blog.etag, modified: blog.modified });
        const now = Date.now();
        // unfollowed while its site was answering
        if (!db.prepare("SELECT 1 FROM blogs WHERE id = ?").get(blog.id)) return;
        if (got === "failed") {
          const failures = blog.failures + 1;
          db.prepare("UPDATE blogs SET failures = ?, next_at = ? WHERE id = ?").run(failures, iso(now + Math.min(EVERY * 2 ** failures, SLOWEST)), blog.id);
          return;
        }
        if (got !== "same") {
          savePosts(blog.id, got.feed, blog.read_at, iso(now));
          db.prepare("UPDATE blogs SET name = COALESCE(?, name), image = COALESCE(?, image), etag = ?, modified = ? WHERE id = ?").run(got.feed.title, got.feed.image, got.marks.etag, got.marks.modified, blog.id);
        }
        db.prepare("UPDATE blogs SET failures = 0, read_at = ?, next_at = ? WHERE id = ?").run(iso(now), iso(now + EVERY), blog.id);
      } catch (error) {
        console.error("[blogs]", error);
        db.prepare("UPDATE blogs SET next_at = ? WHERE id = ?").run(iso(Date.now() + EVERY), blog.id);
      }
    }),
  );
  await refreshIcons();
}
