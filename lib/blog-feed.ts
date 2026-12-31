/**
 * Finding and reading the feed (RSS or Atom) of a blog, a newsletter or any
 * other site, for lib/blogs.ts. She pastes the site's own address; its page
 * says where the feed is, and if it doesn't, the usual places are tried.
 * The card of a link in a post is read here too, with the same care.
 *
 * Everything read here is a stranger's: only public https addresses are
 * asked, redirects are followed by hand with the same check each time, the
 * answer has a size and a time limit, and all text comes out plain.
 */
import type { ChildNode, Element } from "domhandler";
import { DomHandler, Parser, type Handler, type ParserOptions } from "htmlparser2";
import { safeUrl } from "@/lib/people-href";
import { mayFetch } from "@/lib/remote-follow";
import { VERSION } from "@/lib/version";

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_HOPS = 5;
/** for the whole search: her page waits for it */
const FIND_MS = 20_000;
const REFRESH_MS = 15_000;
/** newest posts read from a feed; some list everything ever written */
export const MAX_ENTRIES = 50;
const USUAL_PLACES = ["/feed", "/rss.xml", "/feed.xml", "/atom.xml", "/index.xml", "/rss"];

export type FeedEntry = {
  /** what the feed knows it by; its address when it says nothing else */
  key: string;
  url: string;
  title: string | null;
  text: string | null;
  image: string | null;
  published: string | null;
};
export type Feed = { title: string | null; site: string | null; image: string | null; entries: FeedEntry[] };
export type FeedMarks = { etag: string | null; modified: string | null };
export type FeedAnswer = { feedUrl: string; feed: Feed; marks: FeedMarks };

/* ---------- asking ---------- */

type Page = { url: string; text: string; marks: FeedMarks };

async function readBody(res: Response): Promise<Buffer | null> {
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = res.body?.getReader();
  if (!reader) return null;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(parts);
    size += value.length;
    if (size > MAX_BYTES) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    parts.push(value);
  }
}

/** Older sites aren't always UTF-8: the header says so, or the file's first line. */
function decode(body: Buffer, contentType: string): string {
  const named = /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ?? /^[^>]{0,100}encoding=["']([\w-]+)["']/i.exec(body.subarray(0, 200).toString("latin1"))?.[1];
  try {
    return new TextDecoder(named ?? "utf-8").decode(body);
  } catch {
    return new TextDecoder().decode(body);
  }
}

type Asked = { url: string; res: Response } | "none" | "refused" | "silent";

/** An outside address, redirects followed by hand; the caller reads the body, under the same signal. */
async function ask(address: string, signal: AbortSignal, headers: Record<string, string>): Promise<Asked> {
  let next = address;
  try {
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      if (!(await mayFetch(next))) return "none";
      const res = await fetch(next, { redirect: "manual", signal, headers });
      const to = res.status >= 300 && res.status < 400 && res.status !== 304 ? res.headers.get("location") : null;
      if (res.ok || res.status === 304) return { url: next, res };
      await res.body?.cancel().catch(() => undefined);
      if (!to) return res.status === 404 || res.status === 410 ? "none" : "refused";
      next = secure(new URL(to, next).href);
    }
  } catch {
    return "silent";
  }
  return "none";
}

type Got = Page | "same" | "none" | "refused" | "silent";

/** "none": it answered, but there is nothing there for us. "refused": it won't show us the page. "silent": it didn't answer. */
async function get(address: string, signal: AbortSignal, marks?: FeedMarks): Promise<Got> {
  const asked = await ask(address, signal, {
    accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, text/html;q=0.8, */*;q=0.5",
    "user-agent": `Publik/${VERSION} (feed reader; +https://publik.social)`,
    ...(marks?.etag && { "if-none-match": marks.etag }),
    ...(marks?.modified && { "if-modified-since": marks.modified }),
  });
  if (typeof asked === "string") return asked;
  const { url, res } = asked;
  if (res.status === 304) return "same";
  try {
    const body = await readBody(res);
    if (!body) return "none";
    return {
      url,
      text: decode(body, res.headers.get("content-type") ?? ""),
      marks: { etag: res.headers.get("etag"), modified: res.headers.get("last-modified") },
    };
  } catch {
    return "silent";
  }
}

/** Nearly every site answers on https too, and nothing else is asked (lib/remote-follow). */
const secure = (url: string) => (process.env.PUBLIK_ALLOW_PRIVATE_ADDRESS === "1" ? url : url.replace(/^http:/i, "https:"));

/** The feed at an address, or the one its page points to. "none" when there isn't one, "silent" when the site didn't answer. */
export async function findFeed(address: string): Promise<FeedAnswer | "none" | "silent"> {
  const signal = AbortSignal.timeout(FIND_MS);
  const page = await get(secure(address), signal);
  // some sites keep their pages from anything but a browser, yet hand out the feed
  if (page === "refused") return (await tryEach(usualPlaces(secure(address)), signal)) ?? "silent";
  if (typeof page === "string") return page === "silent" ? "silent" : "none";
  const direct = answer(page);
  if (direct) return direct;
  const found = await tryEach([...readPage(page).feeds, ...usualPlaces(page.url)], signal);
  return found ?? (signal.aborted ? "silent" : "none");
}

/** Where a site's feed tends to be. Medium has one for each writer and publication. */
function usualPlaces(address: string): string[] {
  const { origin, hostname, pathname } = new URL(address);
  const name = /^(www\.)?medium\.com$/.test(hostname) ? pathname.split("/")[1] : "";
  return [...(name ? [`${origin}/feed/${name}`] : []), ...USUAL_PLACES.map((p) => origin + p)];
}

async function tryEach(addresses: string[], signal: AbortSignal): Promise<FeedAnswer | null> {
  for (const url of new Set(addresses)) {
    if (signal.aborted) return null;
    const got = await get(secure(url), signal);
    const found = typeof got === "string" ? null : answer(got);
    if (found) return found;
  }
  return null;
}

function answer(page: Page): FeedAnswer | null {
  const feed = parseFeed(page.text, page.url);
  return feed && { feedUrl: page.url, feed, marks: page.marks };
}

/** What a feed says now. "same" when nothing changed since `marks`. */
export async function readFeed(feedUrl: string, marks: FeedMarks): Promise<FeedAnswer | "same" | "failed"> {
  const page = await get(feedUrl, AbortSignal.timeout(REFRESH_MS), marks);
  if (page === "same") return "same";
  return typeof page === "string" ? "failed" : (answer(page) ?? "failed");
}

/** Tags inside tags: the parser slows to a halt on thousands of levels, which no honest page has. */
const DEEPEST = 500;

/** Reads as far as it can: what comes after far too many levels is left out. */
function walk(text: string, handler: Partial<Handler>, options?: ParserOptions): void {
  let depth = 0;
  const parser = new Parser(
    {
      ...handler,
      onopentag(name, attribs, implied) {
        if (++depth > DEEPEST) throw new RangeError("too deep");
        handler.onopentag?.(name, attribs, implied);
      },
      onclosetag(name, implied) {
        depth--;
        handler.onclosetag?.(name, implied);
      },
    },
    options,
  );
  try {
    parser.end(text);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
  }
}

/** The feeds a web page names in its head, and its icons, best first. */
function readPage(page: Page): { feeds: string[]; icons: string[] } {
  const feeds: string[] = [];
  const icons: { href: string; size: number }[] = [];
  walk(page.text, {
    onopentag(name, at) {
      if (name !== "link" || !at.href) return;
      const rel = (at.rel ?? "").toLowerCase().split(/\s+/);
      const href = absolute(at.href, page.url);
      if (!href) return;
      if (rel.includes("alternate") && /^application\/(rss|atom)\+xml/i.test(at.type ?? "") && !/comments?\b/i.test(`${at.title ?? ""} ${href}`)) feeds.push(href);
      const touch = rel.some((r) => r.startsWith("apple-touch-icon"));
      // the size it says it has; an icon for phones is large and has no see-through parts, so it goes first
      if (touch || rel.includes("icon")) icons.push({ href, size: (touch ? 1000 : 0) + (parseInt(at.sizes ?? "") || (/svg/i.test(`${at.type} ${href}`) ? 256 : 1)) });
    },
  });
  return { feeds: feeds.slice(0, 5), icons: icons.sort((a, b) => b.size - a.size).map((i) => secure(i.href)) };
}

/** Where a site's icon is: the ones its page names, and the places browsers look by themselves. */
export async function siteIcons(site: string): Promise<{ named: string[]; usual: string[] }> {
  const page = await get(secure(site), AbortSignal.timeout(PREVIEW_MS));
  const { origin } = new URL(typeof page === "string" ? secure(site) : page.url);
  return { named: typeof page === "string" ? [] : readPage(page).icons, usual: [`${origin}/apple-touch-icon.png`, `${origin}/favicon.ico`] };
}

const PREVIEW_MS = 10_000;

/** What a page says about itself, for the card of a link (lib/link-cards). "silent" when it can't be read now. */
export async function readPreview(address: string): Promise<{ title: string | null; text: string | null; image: string | null } | "silent"> {
  const page = await get(secure(address), AbortSignal.timeout(PREVIEW_MS));
  if (page === "silent" || page === "refused") return "silent";
  const nothing = { title: null, text: null, image: null };
  if (typeof page === "string" || !/<(html|head|meta|title)[\s>]/i.test(page.text.slice(0, 5000))) return nothing;
  const said = new Map<string, string>();
  let title = "";
  let within = false;
  walk(page.text, {
    onopentag(name, at) {
      if (name === "title" && !title) within = true;
      const key = (at.property ?? at.name ?? "").toLowerCase();
      if (name === "meta" && at.content?.trim() && !said.has(key)) said.set(key, at.content.trim());
    },
    onclosetag(name) {
      if (name === "title") within = false;
    },
    ontext(data) {
      if (within) title += data;
    },
  });
  const first = (...keys: string[]) => keys.map((k) => said.get(k)).find(Boolean) ?? null;
  const line = (raw: string | null, max: number) => (raw && cut(raw.replace(/\s+/g, " ").trim(), max)) || null;
  return {
    title: line(first("og:title", "twitter:title") ?? title, 300),
    text: line(first("og:description", "twitter:description", "description"), 300),
    image: httpsOnly(absolute(first("og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"), page.url)),
  };
}

/**
 * Where a page links with rel="me", for lib/verified-links. "silent" when it
 * can't be read now. A page that sends us on to another site has no say about
 * its own address, so its links don't count (www or not is the same site).
 */
export async function readMeLinks(address: string): Promise<string[] | "silent"> {
  const asked = await ask(secure(address), AbortSignal.timeout(PREVIEW_MS), { accept: "text/html,application/xhtml+xml", "user-agent": `Publik/${VERSION} (+https://publik.social)` });
  if (asked === "none") return [];
  if (typeof asked === "string") return "silent";
  const { url, res } = asked;
  const site = (a: string) => new URL(a).host.replace(/^www\./, "");
  const type = res.headers.get("content-type") ?? "";
  // only a web page: a file someone uploaded there can say anything
  if (site(url) !== site(address) || !/^(text\/html|application\/xhtml\+xml)\b/i.test(type)) {
    await res.body?.cancel().catch(() => undefined);
    return [];
  }
  const body = await readBody(res).catch(() => "silent" as const);
  if (body === "silent") return "silent";
  const links: string[] = [];
  walk(body ? decode(body, type) : "", {
    onopentag(name, at) {
      if ((name !== "a" && name !== "link") || !(at.rel ?? "").toLowerCase().split(/\s+/).includes("me")) return;
      const href = absolute(at.href, url);
      if (href) links.push(href);
    },
  });
  return links;
}

/** A picture on someone else's site, as it is; null when it can't be had. */
export async function readPicture(address: string): Promise<Buffer | null> {
  const asked = await ask(address, AbortSignal.timeout(PREVIEW_MS), { accept: "image/webp,image/jpeg,image/png,image/*;q=0.8", "user-agent": `Publik/${VERSION} (+https://publik.social)` });
  if (typeof asked === "string") return null;
  return readBody(asked.res).catch(() => null);
}

/* ---------- reading ---------- */

function absolute(href: string | null | undefined, base: string): string | null {
  if (!href?.trim()) return null;
  try {
    return safeUrl(new URL(href.trim(), base).href);
  } catch {
    return null;
  }
}
const httpsOnly = (url: string | null) => (url?.startsWith("https:") ? url : null);

const elements = (nodes: ChildNode[]) => nodes.filter((n): n is Element => n.type === "tag");
const kids = (el: Element, ...names: string[]) => elements(el.children).filter((c) => names.includes(c.name.toLowerCase()));

/** Everything written inside, tags of an Atom post in XHTML included as tags. */
function inside(nodes: ChildNode[], keepTags: boolean): string {
  let out = "";
  for (const n of nodes) {
    if (n.type === "text") out += keepTags ? n.data.replace(/&/g, "&amp;").replace(/</g, "&lt;") : n.data;
    else if (n.type === "cdata") out += inside(n.children, keepTags);
    else if (n.type === "tag") out += keepTags ? `<${n.name}>${inside(n.children, true)}</${n.name}>` : inside(n.children, false);
  }
  return out;
}
const written = (el: Element | undefined): string => (el ? inside(el.children, el.attribs.type === "xhtml").trim() : "");

const BLOCKS = new Set(["p", "div", "br", "li", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre", "figure", "tr"]);
const UNSEEN = new Set(["script", "style", "figcaption"]);

/** A stranger's HTML as plain text, and the first picture in it. */
function plain(html: string): { text: string; image: string | null } {
  let text = "";
  let image: string | null = null;
  let unseen = 0;
  walk(html, {
    onopentag(name, at) {
      if (UNSEEN.has(name)) unseen++;
      if (BLOCKS.has(name)) text += "\n\n";
      // a one-pixel picture only counts readers
      if (name === "img" && at.src && at.width !== "1" && at.height !== "1") image ??= at.src;
    },
    onclosetag(name) {
      if (UNSEEN.has(name)) unseen--;
      if (BLOCKS.has(name)) text += "\n\n";
    },
    ontext(data) {
      if (unseen === 0) text += data.replace(/\s+/g, " ");
    },
  });
  return { text: text.replace(/ *\n[\n ]*/g, "\n\n").replace(/ {2,}/g, " ").trim(), image };
}

const oneLine = (html: string) => plain(html).text.replace(/\s+/g, " ").trim();

function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  return `${head.slice(0, Math.max(head.lastIndexOf(" "), max - 40)).trimEnd()}…`;
}

function dateOf(raw: string): string | null {
  const at = Date.parse(raw);
  // a feed's "0001-01-01" or 1970 is no date
  return Number.isFinite(at) && at > 86_400_000 * 365 ? new Date(at).toISOString().replace(/\.\d+Z$/, "Z") : null;
}

/** Atom has several links, told apart by rel; RSS has one, as text. */
function linkOf(el: Element, base: string): string | null {
  const links = kids(el, "link");
  const page = links.find((l) => l.attribs.href && (!l.attribs.rel || l.attribs.rel === "alternate"));
  const text = links.map(written).find(Boolean);
  return absolute(page?.attribs.href ?? text, base);
}

function pictureOf(entry: Element, base: string): string | null {
  // YouTube and others wrap theirs in media:group
  const media = [entry, ...kids(entry, "media:group")].flatMap((el) => kids(el, "media:content", "media:thumbnail", "enclosure", "link"));
  const isImage = (el: Element) =>
    el.name === "media:thumbnail" ||
    /^image\//i.test(el.attribs.type ?? "") ||
    el.attribs.medium === "image";
  const found = media.find((el) => isImage(el) && (el.name.toLowerCase() !== "link" || el.attribs.rel === "enclosure"));
  return httpsOnly(absolute(found?.attribs.url ?? found?.attribs.href ?? kids(entry, "itunes:image")[0]?.attribs.href, base));
}

function entryOf(el: Element, base: string): FeedEntry | null {
  const first = (...names: string[]) => names.map((n) => written(kids(el, n)[0])).find(Boolean) ?? "";
  const guid = kids(el, "guid")[0];
  const id = first("guid", "id");
  const url =
    linkOf(el, base) ??
    (guid && guid.attribs.ispermalink !== "false" && guid.attribs.isPermaLink !== "false" && /^https?:/i.test(id) ? safeUrl(id) : null) ??
    // a podcast episode without a page of its own: the sound itself
    absolute(kids(el, "enclosure")[0]?.attribs.url, base);
  if (!url) return null;
  const short = first("description", "summary", "itunes:summary", "media:description");
  const full = first("content:encoded", "content");
  const title = oneLine(first("title")) || null;
  const body = plain(short || full);
  const image = pictureOf(el, base) ?? httpsOnly(absolute(body.image ?? (short && full ? plain(full).image : null), base));
  return {
    key: (id || url).slice(0, 1000),
    url,
    title: title && cut(title, 300),
    // under a title a few lines are plenty; a post without one is all text
    text: (title ? cut(body.text.replace(/\s+/g, " "), 300) : cut(body.text, 1000)) || null,
    image,
    published: dateOf(first("pubdate", "published", "dc:date", "updated")),
  };
}

/** RSS 2.0, RSS 1.0 or Atom; null when it is something else, such as a web page. */
export function parseFeed(xml: string, base: string): Feed | null {
  if (!/<(rss|feed|rdf:rdf)[\s>]/i.test(xml.slice(0, 5000))) return null;
  let root: Element | undefined;
  try {
    const dom = new DomHandler();
    // its methods live on its class, so they are handed over one by one
    walk(
      xml,
      {
        onparserinit: (p) => dom.onparserinit(p),
        onopentag: (name, attribs) => dom.onopentag(name, attribs),
        onclosetag: () => dom.onclosetag(),
        ontext: (data) => dom.ontext(data),
        oncdatastart: () => dom.oncdatastart(),
        oncdataend: () => dom.oncdataend(),
        oncomment: (data) => dom.oncomment(data),
        oncommentend: () => dom.oncommentend(),
        onprocessinginstruction: (name, data) => dom.onprocessinginstruction(name, data),
        onend: () => dom.onend(),
      },
      { xmlMode: true, decodeEntities: true, lowerCaseTags: true },
    );
    root = elements(dom.root.children).find((e) => /^(rss|feed|rdf:rdf)$/.test(e.name));
    if (!root) return null;
    const channel = root.name === "feed" ? root : kids(root, "channel")[0];
    if (!channel) return null;
    const site = linkOf(channel, base) ?? new URL(base).origin;
    const image =
      written(kids(kids(channel, "image")[0] ?? channel, "url")[0]) || kids(channel, "itunes:image")[0]?.attribs.href || written(kids(channel, "icon")[0]) || written(kids(channel, "logo")[0]);
    const entries = [...kids(channel, "item", "entry"), ...(root.name === "rdf:rdf" ? kids(root, "item") : [])]
      .slice(0, 1000)
      .map((el) => entryOf(el, site))
      .filter((e) => e != null)
      // newest first, whatever order the feed has; undated ones keep theirs
      .sort((a, b) => (a.published && b.published ? b.published.localeCompare(a.published) : 0))
      .slice(0, MAX_ENTRIES);
    return { title: cut(oneLine(written(kids(channel, "title")[0])), 120) || null, site, image: httpsOnly(absolute(image, base)), entries };
  } catch {
    // broken beyond reading
    return null;
  }
}
