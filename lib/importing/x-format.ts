/**
 * What's in the archive X makes (Settings, Your account, Download an archive
 * of your data). Used on the server to import it, and in the browser to send
 * only what the import needs, so nothing here may use Node:
 *
 *   data/tweets.js, tweets-part1.js    everything she posted (tweet.js in older ones)
 *   data/note-tweet.js                 the whole words of posts over 280 characters
 *   data/tweets_media/{post}-{name}    their pictures and clips
 *   data/account.js                    who she is there
 *
 * Reposts and replies to other people are only counted: they aren't hers
 * alone, or make no sense without the posts around them. Her own threads
 * stay together. Direct messages and the rest are never opened.
 */
export const X_POSTS = /(^|\/)tweets?(-part\d+)?\.js$/;
export const X_LONG = /(^|\/)note-tweet(-part\d+)?\.js$/;
export const X_ACCOUNT = /(^|\/)account\.js$/;
/** what she wrote in a community or for a circle: only how many there are is told */
export const X_CLOSED = /(^|\/)(community-tweet|twitter-circle-tweet)(-part\d+)?\.js$/;
const MEDIA = /(?:^|\/)tweets?_media\/(\d+)-([^/]+)$/;

type Json = Record<string, unknown>;
const object = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.map(object) : []);
const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** Each file is a script that sets one list: window.YTD.tweets.part0 = [ … ]. Only the list is read; it is never run. */
export function readList(script: string): Json[] {
  const data: unknown = JSON.parse(script.replace(/^\s*window\.[\w.]+\s*=\s*/, "").replace(/;\s*$/, ""));
  if (!Array.isArray(data)) throw new Error("x: not a list");
  return data.map(object);
}

export type XAccount = { id: string; name: string };
export function readAccount(script: string): XAccount {
  const account = object(readList(script)[0]?.account);
  return { id: text(account.accountId), name: text(account.username) };
}

export type XPost = {
  /** its number there */
  key: string;
  date: string;
  body: string;
  language: string | null;
  /** its pictures were marked as sensitive */
  hidden: boolean;
  /** the post of hers it continues */
  follows: string | null;
  /** `name` is null when the file isn't in the archive */
  media: { name: string | null; alt: string | null }[];
};

export type XPosts = { posts: XPost[]; left: { reposts: number; replies: number } };

const unescaped = (s: string) => s.replace(/&(lt|gt|quot|#39|amp);/g, (_, c: string) => ({ lt: "<", gt: ">", quot: '"', "#39": "'", amp: "&" })[c]!);
/** X has its own codes for "can't tell" and "only pictures", and two old ones for languages */
const language = (code: string) => ({ in: "id", iw: "he" })[code] ?? (/^[a-z]{2}$/.test(code) ? code : null);
const lastPart = (address: unknown) => text(address).split(/[?#]/)[0].split("/").pop() ?? "";
const stem = (name: string) => name.replace(/\.\w+$/, "");

/** The links in a text, from t.co's address to the real one. */
function links(...found: Json[][]): Map<string, string> {
  const out = new Map<string, string>();
  for (const u of found.flat()) {
    const short = Object.values(u).find((v): v is string => typeof v === "string" && /^https?:\/\/t\.co\/\w+$/.test(v));
    const long = text(u.expanded_url) || text(u.expandedUrl);
    if (short && /^https?:\/\//.test(long)) out.set(short, long);
  }
  return out;
}

/** Long posts are cut in the main file. The whole words are apart, under a number of their own: they are matched by time and how they begin. */
function longWords(notes: Json[]): (tweet: Json, time: number) => Json | null {
  const byTime = new Map<number, Json[]>();
  for (const raw of notes) {
    const note = object(raw.noteTweet);
    const time = Date.parse(text(note.createdAt));
    const core = object(note.core);
    if (!Number.isFinite(time) || !text(core.text)) continue;
    const second = Math.floor(time / 1000);
    byTime.set(second, [...(byTime.get(second) ?? []), core]);
  }
  const plain = (s: string) => unescaped(s).replace(/\s+/g, " ").trim();
  return (tweet, time) => {
    const second = Math.floor(time / 1000);
    const start = plain(text(tweet.full_text).replace(/\s*(…|\.\.\.)?\s*(https?:\/\/t\.co\/\w+\s*)*$/, "").replace(/^(@\w+\s+)+/, ""));
    const near = [0, 1, -1, 2, -2].flatMap((d) => byTime.get(second + d) ?? []);
    return near.find((core) => plain(text(core.text)).replace(/^(@\w+\s+)+/, "").startsWith(start)) ?? null;
  };
}

/** `files` are all names in the archive. */
export function readPosts(raw: Json[], notes: Json[], account: XAccount | null, files: string[]): XPosts {
  const mediaOf = new Map<string, { file: string; name: string }[]>();
  for (const name of files) {
    const [, post, file] = MEDIA.exec(name) ?? [];
    if (post) mediaOf.set(post, [...(mediaOf.get(post) ?? []), { file, name }]);
  }
  const tweets = raw.map((r) => (r.tweet ? object(r.tweet) : r)).filter((t) => /^\d+$/.test(text(t.id_str) || text(t.id)));
  const idOf = (t: Json) => text(t.id_str) || text(t.id);
  const all = new Set(tweets.map(idOf));

  // an edited post is there once for each version: only the last one counts
  const newest = new Map<string, string>();
  for (const t of tweets) {
    const edit = object(t.edit_info);
    const versions = [edit.initial, object(edit.edit).editControlInitial].map(object).flatMap((v) => (Array.isArray(v.editTweetIds) ? v.editTweetIds : [])).filter((v): v is string => all.has(String(v)));
    const last = versions.sort((a, b) => a.length - b.length || a.localeCompare(b)).at(-1);
    for (const v of versions) newest.set(v, last!);
  }

  const whole = longWords(notes);
  const out: XPosts = { posts: [], left: { reposts: 0, replies: 0 } };
  const kept = new Set<string>();
  const dated = tweets
    .map((t) => ({ t, id: idOf(t), time: Date.parse(text(t.created_at)) }))
    .filter(({ id, time }) => Number.isFinite(time) && (newest.get(id) ?? id) === id)
    // oldest first, so the start of a thread is known before what follows it
    .sort((a, b) => a.time - b.time || a.id.length - b.id.length || a.id.localeCompare(b.id));
  for (const { t, id, time } of dated) {
    if (kept.has(id)) continue;
    const full = text(t.full_text) || text(t.text);
    if (/^RT @\w+:/.test(full)) {
      out.left.reposts++;
      continue;
    }
    const answered = text(t.in_reply_to_status_id_str) || text(t.in_reply_to_status_id);
    const follows = answered && (newest.get(answered) ?? answered);
    const to = text(t.in_reply_to_user_id_str) || text(t.in_reply_to_user_id);
    if (follows ? !kept.has(follows) : to && to !== account?.id) {
      out.left.replies++;
      continue;
    }
    const entities = object(t.entities);
    // only the extended list has every picture, and says which are clips
    const extended = list(object(t.extended_entities).media);
    const shown = extended.length ? extended : list(entities.media);
    const there = mediaOf.get(id) ?? [];
    const media = shown.map((m) => {
      const names = [m.media_url_https, m.media_url, ...list(object(m.video_info).variants).map((v) => v.url)].map(lastPart).filter(Boolean);
      const file = there.find((f) => names.includes(f.file)) ?? there.find((f) => names.some((n) => stem(n) === stem(f.file)));
      return { name: file?.name ?? null, alt: text(m.ext_alt_text) || null };
    });

    const long = whole(t, time);
    let body = unescaped(long ? text(long.text) : full);
    const real = links(list(entities.urls), list(long?.urls));
    // a picture is a link at the end of the words
    const pictures = new Set([...shown, ...list(entities.media)].map((m) => text(m.url)));
    body = body.replace(/https?:\/\/t\.co\/\w+/g, (at) => (pictures.has(at) ? "" : (real.get(at) ?? at)));
    // continuing her own thread, a post used to begin with her own name
    const own = follows ? text(t.in_reply_to_screen_name) || account?.name : "";
    if (own) body = body.replace(new RegExp(`^(@${own.replace(/\W/g, "")}\\s+)+`, "i"), "");
    body = body.replace(/[ \t]+\n/g, "\n").trim();
    if (!body && !media.length) continue;

    kept.add(id);
    out.posts.push({
      key: id,
      date: new Date(time).toISOString(),
      body,
      language: language(text(t.lang)),
      hidden: t.possibly_sensitive === true && media.length > 0,
      follows: follows || null,
      media,
    });
  }
  return out;
}
