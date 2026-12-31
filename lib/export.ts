/**
 * "Download everything": one .tar file with
 *
 *   publik.db   the whole database, to start a new Publik from (lib/import.ts)
 *   uploads/    every photo and video, as uploaded
 *   readable/   the same posts as plain files, usable without Publik
 *
 * The database is copied with VACUUM INTO (a plain file copy can miss recent
 * writes in WAL mode), and the copy leaves out sign-in sessions and her
 * Mollie and Lettermint keys.
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { db, UPLOAD_DIR } from "@/db/client";
import { textFromHtml } from "@/lib/articles";
import { config, HANDLE_KEY } from "@/lib/config";
import { EMAIL_KEY, EMAIL_SECRET } from "@/lib/email/config";
import { listReaders } from "@/lib/email/readers";
import { listEvents, isOnline } from "@/lib/events/events";
import { listGuests } from "@/lib/events/guests";
import "@/lib/groups-by-email"; // its tables are cleaned below
import { listBlogs } from "@/lib/blogs";
import { allIntroductions } from "@/lib/introductions";
import "@/lib/shared-drafts";
import { allSeries } from "@/lib/series";
import { allComments } from "@/lib/comments";
import { picksHtml } from "@/lib/picks";
import { getProfile } from "@/lib/profile";
import { listLive } from "@/lib/support/supporters";
import { COMMUNITY_URL } from "@/lib/community";
import { PAUSED_KEY } from "@/lib/paused";
import { MOLLIE_KEY, plainAmount } from "@/lib/support/config";
import { MOVE_SETTINGS } from "@/lib/support/moved";
import { tarStream, type TarSource } from "@/lib/tar";

const DATA_DIR = path.dirname(UPLOAD_DIR);

type PostRow = {
  id: string;
  kind: string;
  title: string | null;
  subtitle: string | null;
  body: string;
  content_html: string | null;
  rest_html: string | null;
  url: string | null;
  slug: string | null;
  visibility: string;
  published_at: string | null;
  archived_at: string | null;
  edited_at: string | null;
  in_reply_to: string | null;
  created_at: string;
};
type MediaRow = { id: string; post_id: string | null; position: number; media_type: string; mime: string; path: string; alt_text: string | null };

/** media id -> file name in uploads/ ("ab12cd34.jpg") */
function uploadFiles(): Map<string, string> {
  const files = new Map<string, string>();
  if (!existsSync(UPLOAD_DIR)) return files;
  for (const name of readdirSync(UPLOAD_DIR)) files.set(name.replace(/\.[^.]+$/, ""), name);
  return files;
}

const json = (value: unknown) => Buffer.from(JSON.stringify(value, null, 2) + "\n");

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const README = (address: string, date: string) => `Everything from ${address}, downloaded ${date}.

publik.db    The whole database. To move to a new Publik, choose
             "Start from a download" on its setup screen and pick this file
             (the .tar file you downloaded, not this folder).
uploads/     Every photo, video and podcast episode on your Publik. A name ending in -original
             is the full-size photo, where you kept print quality.
readable/    The same posts as plain files you can open without Publik:
             posts.json (all posts, with which uploads belong to each),
             articles/ (each essay as a web page), profile.json,
             followers.json, following.json, blogs.opml (the blogs and
             newsletters you follow, for any RSS reader) and, if people get your
             essays by email, email-readers.csv, and supporters.csv for
             people who support you with money. events.json has your events
             and who said they were coming.

Your Mollie key isn't in here. After a move, paste it again in
Manage > Support, and payments carry on from the new address.

Keep this file private. publik.db holds your account's keys, which let
anyone with the file post as you, and your password in scrambled form.
`;

/** a cell a spreadsheet reads as text: quoted, and never as a formula */
const csv = (value: string) => `"${(/^[=+\-@]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;

function readableFiles(root: string): TarSource[] {
  const files = uploadFiles();
  const posts = db
    .prepare(
      `SELECT id, kind, title, subtitle, body, content_html, rest_html, url, slug, visibility, published_at, archived_at, edited_at, in_reply_to, created_at
       FROM posts ORDER BY COALESCE(published_at, created_at)`,
    )
    .all() as PostRow[];
  const media = db.prepare("SELECT id, post_id, position, media_type, mime, path, alt_text FROM media ORDER BY post_id, position").all() as MediaRow[];
  const byPost = new Map<string, MediaRow[]>();
  for (const m of media) if (m.post_id) byPost.set(m.post_id, [...(byPost.get(m.post_id) ?? []), m]);
  const episodes = new Map(
    (db.prepare("SELECT post_id, number, seconds, quote, quote_at FROM episodes").all() as { post_id: string; number: number; seconds: number; quote: string | null; quote_at: number | null }[]).map(
      ({ post_id, ...e }) => [post_id, { number: e.number, seconds: e.seconds, quote: e.quote, quoteAt: e.quote_at }],
    ),
  );
  const mediaFile = (m: MediaRow) => (files.get(m.id) ? `uploads/${files.get(m.id)}` : null);

  const out: TarSource[] = [];
  out.push({
    name: `${root}/readable/posts.json`,
    data: json(
      posts.map((p) => ({
        id: p.id,
        kind: p.kind,
        title: p.title,
        subtitle: p.subtitle,
        text: p.rest_html ? `${p.body}\n\n${textFromHtml(p.rest_html)}` : p.body,
        link: p.url,
        audience: p.rest_html ? "supporters" : p.visibility,
        published: p.published_at,
        // hers alone: its date is when it was first posted
        ...(p.archived_at && { archived: true, date: p.created_at }),
        edited: p.edited_at,
        replyTo: p.in_reply_to,
        ...(episodes.has(p.id) && { episode: episodes.get(p.id) }),
        address: `${config.origin}/posts/${p.id}`,
        media: (byPost.get(p.id) ?? []).map((m) => ({ type: m.media_type, file: mediaFile(m), ...(files.has(`${m.id}-original`) && { original: `uploads/${files.get(`${m.id}-original`)}` }), description: m.alt_text })),
      })),
    ),
  });

  for (const p of posts) {
    if (p.content_html == null) continue;
    // essay pictures point at /api/media/{id}; point them at the downloaded files instead
    const html = (p.content_html + (p.rest_html ?? "") + picksHtml(p.id)).replace(/\/api\/media\/([A-Za-z0-9_-]+)/g, (whole, id: string) =>
      files.get(id) ? `../../uploads/${files.get(id)}` : whole,
    );
    const day = (p.published_at ?? p.created_at).slice(0, 10);
    const slug = (p.slug ?? p.id).replace(/[^a-z0-9-]+/gi, "-").slice(0, 60);
    const title = escapeHtml(p.title ?? "Untitled");
    out.push({
      name: `${root}/readable/articles/${day}-${slug}.html`,
      data: Buffer.from(
        `<!doctype html>\n<meta charset="utf-8">\n<title>${title}</title>\n<h1>${title}</h1>\n` +
          (p.subtitle ? `<p><em>${escapeHtml(p.subtitle)}</em></p>\n` : "") +
          `<p><small>${day}</small></p>\n${html}\n`,
      ),
    });
  }

  const profile = getProfile();
  out.push({
    name: `${root}/readable/profile.json`,
    data: json({ address: config.displayHandle, name: profile.name, tagline: profile.tagline, bio: profile.bio, links: profile.fields }),
  });
  out.push({ name: `${root}/readable/followers.json`, data: json(db.prepare("SELECT follower_uri AS account, created_at AS since FROM followers ORDER BY created_at").all()) });
  const emailReaders = listReaders();
  if (emailReaders.length) {
    out.push({
      name: `${root}/readable/email-readers.csv`,
      data: Buffer.from("email,subscribed\n" + emailReaders.map((r) => `${csv(r.email)},${r.confirmed_at ?? ""}\n`).join("")),
    });
  }
  const supporters = listLive();
  if (supporters.length) {
    out.push({
      name: `${root}/readable/supporters.csv`,
      data: Buffer.from(
        "email,amount,currency,every,state,since,paid until,from\n" +
          supporters.map((p) => `${csv(p.email)},${p.amount_cents ? plainAmount(p.amount_cents, p.currency) : ""},${p.currency},${p.period},${p.state},${p.started_at ?? ""},${p.paid_until ?? ""},${p.source}\n`).join(""),
      ),
    });
  }
  out.push({
    name: `${root}/readable/following.json`,
    data: json(db.prepare("SELECT actor_uri AS account, handle, name, state, followed_at AS since FROM following ORDER BY followed_at").all()),
  });
  const { coming, past } = listEvents();
  if (coming.length + past.length) {
    out.push({
      name: `${root}/readable/events.json`,
      data: json(
        [...coming, ...past].map((e) => ({
          title: e.title,
          starts: e.starts_at,
          ends: e.ends_at,
          timeZone: e.zone,
          place: isOnline(e) ? "Online" : e.place,
          ...(isOnline(e) ? { link: e.place } : { ...(e.address && { exactAddress: e.address }), ...(e.link && { link: e.link }) }),
          about: e.about,
          gettingIn: e.getting_in,
          places: e.places,
          for: e.audience,
          cancelled: e.cancelled_at,
          address: `${config.origin}/events/${e.slug}`,
          photo: e.cover_media_id && files.has(e.cover_media_id) ? `uploads/${files.get(e.cover_media_id)}` : null,
          guests: listGuests(e.id).map((g) => ({ name: g.name, email: g.email, people: g.people, answer: g.invited ? null : g.answer, invited: g.invited === 1, confirmed: g.confirmed === 1, message: g.message })),
        })),
      ),
    });
  }
  const comments = allComments();
  if (comments.length) out.push({ name: `${root}/readable/comments.json`, data: json(comments) });
  const introductions = allIntroductions();
  if (introductions.length) out.push({ name: `${root}/readable/introductions.json`, data: json(introductions.map(({ name, about, url, words, email, at, essay }) => ({ name, about, link: url, words, email, at, essay: essay?.title ?? null }))) });
  const series = allSeries();
  if (series.length) out.push({ name: `${root}/readable/series.json`, data: json(series.map(({ name, line, kind, essays }) => ({ name, about: line, kind, essays: essays.map((e) => e.title) }))) });
  const blogs = listBlogs();
  if (blogs.length) {
    out.push({
      name: `${root}/readable/blogs.opml`,
      data: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n<head><title>Blogs and newsletters</title></head>\n<body>\n` +
          blogs.map((b) => `<outline type="rss" text="${escapeHtml(b.name)}" xmlUrl="${escapeHtml(b.feed_url)}" htmlUrl="${escapeHtml(b.site_url)}"/>\n`).join("") +
          "</body>\n</opml>\n",
      ),
    });
  }
  return out;
}

/** The download's folder name and file name: "publik-sam-2026-12-20". */
export function exportName(): string {
  return `publik-${config.handle}-${new Date().toISOString().slice(0, 10)}`;
}

export async function* exportArchive(): AsyncGenerator<Buffer> {
  const root = exportName();
  const copy = path.join(DATA_DIR, `.export-${randomBytes(6).toString("hex")}.db`);
  try {
    db.prepare("VACUUM INTO ?").run(copy);
    const scrub = new DatabaseSync(copy);
    // whatever is still waiting stays with this Publik: loaded somewhere else, it
    // would publish the essay or email the same readers a second time
    scrub.exec(`
      DELETE FROM sessions;
      DELETE FROM known_devices;
      DELETE FROM reading_links;
      DELETE FROM reading_sessions;
      DELETE FROM comment_sessions;
      DELETE FROM essay_comments WHERE state = 'unconfirmed';
      DELETE FROM sent_lines WHERE friend IS NOT NULL;
      DELETE FROM introductions WHERE state = 'unconfirmed';
      DELETE FROM shared_drafts;
      UPDATE friend_months SET asked_email = NULL, secret_hash = NULL;
      DELETE FROM article_schedule;
      DELETE FROM event_outbox;
      DELETE FROM group_email_sessions;
      UPDATE group_email_members SET link_hash = NULL;
      DELETE FROM settings WHERE key IN ('${MOLLIE_KEY}', ${MOVE_SETTINGS.map((name) => `'${name}'`).join(", ")}, '${EMAIL_KEY}', '${EMAIL_SECRET}', '${COMMUNITY_URL}', '${PAUSED_KEY}');
      DELETE FROM imports WHERE state = 'checked';
      UPDATE imports SET state = 'failed', file = NULL WHERE state = 'running';
      UPDATE email_readers SET welcome_due = NULL;
      UPDATE email_mailings SET state = 'cancelled', content_json = NULL WHERE state IN ('waiting', 'sending', 'held');
    `);
    // a username set on the server (ACTOR_HANDLE, as on hosted copies) isn't in
    // the settings; without it the new Publik would come up as @me with new keys
    scrub.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(HANDLE_KEY, config.handle);
    scrub.exec("VACUUM");
    scrub.close();

    async function* sources(): AsyncGenerator<TarSource> {
      yield { name: `${root}/README.txt`, data: Buffer.from(README(config.displayHandle, new Date().toISOString().slice(0, 10))) };
      yield { name: `${root}/publik.db`, file: copy, size: statSync(copy).size };
      if (existsSync(UPLOAD_DIR)) {
        for (const name of readdirSync(UPLOAD_DIR)) {
          const file = path.join(UPLOAD_DIR, name);
          const info = statSync(file);
          if (info.isFile()) yield { name: `${root}/uploads/${name}`, file, size: info.size, mtime: info.mtime };
        }
      }
      yield* readableFiles(root);
    }
    yield* tarStream(sources());
  } finally {
    await rm(copy, { force: true });
  }
}
