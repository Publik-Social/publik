/**
 * Reads WordPress's export (Tools > Export): one .xml file, or a .zip with
 * one or more of them, as WordPress.com makes. Only posts are looked at,
 * and the list of uploaded pictures, for covers and galleries. The pictures
 * themselves aren't in the file: they are copied from the site.
 *
 * WordPress leaves a lot in a post's text for the site to work out when it is
 * shown: blank lines for paragraphs, [shortcodes], and notes about its blocks.
 * That is done here, in wordPressHtml; the rest is in essay-html. What readers
 * couldn't all see on the old site never becomes more public here.
 */
import { open, readFile } from "node:fs/promises";
import { isTag, isText, type ChildNode, type Element } from "domhandler";
import { parseDocument, Parser } from "htmlparser2";
import { openArchive } from "@/lib/importing/archive";
import { classOf, esc, find, has, inside, picturesIn, textOf, web, type Kit, type Service } from "@/lib/importing/essay-html";
import { player } from "@/lib/importing/ghost-html";
import { isoDate } from "@/lib/importing/substack";

const XML_MAX = 300 * 1024 * 1024;
const HTML_MAX = 5 * 1024 * 1024;

export type WordPressEssay = {
  /** WordPress's own address for the post, which never changes */
  key: string;
  title: string;
  subtitle: string | null;
  name: string;
  date: string | null;
  forEveryone: boolean;
  who: "public" | "subscribers" | "paying" | "draft";
  html: string;
  cover: string | null;
  pictures: string[];
  /** parts only some of its readers could see */
  hidden: number;
};

export type WordPressFile = {
  essays: WordPressEssay[];
  left: { pages: number; empty: number };
  host: string | null;
  /** which post a link on her old site goes to */
  linked: (href: string) => string | null;
};

export class NotWordPress extends Error {}

type Item = { fields: Map<string, string>; meta: Map<string, string> };

/** The posts and uploads in the file, read as a stream of tags. */
function items(xml: string): { items: Item[]; hosts: string[] } {
  const out: Item[] = [];
  const hosts: string[] = [];
  let version = false;
  let item: Item | null = null;
  let key = "";
  let words: string[] = [];
  const parser = new Parser(
    {
      onopentag: (name) => {
        words = [];
        if (name === "item") item = { fields: new Map(), meta: new Map() };
      },
      ontext: (text) => void words.push(text),
      onclosetag: (name) => {
        const value = words.join("");
        words = [];
        if (!item) {
          if (name === "wp:wxr_version") version = true;
          // the site's address, and on WordPress.com also the one it began with
          if ((name === "link" || name === "wp:base_blog_url" || name === "wp:base_site_url") && URL.canParse(value.trim())) hosts.push(bare(new URL(value.trim()).host));
        } else if (name === "item") {
          out.push(item);
          item = null;
        } else if (name === "wp:meta_key") key = value;
        else if (name === "wp:meta_value") item.meta.set(key, value);
        // comments come inside the item too, and none of their names are the post's
        else if (!item.fields.has(name)) item.fields.set(name, value);
      },
    },
    { xmlMode: true },
  );
  parser.write(xml);
  parser.end();
  if (!version) throw new Error("no wxr_version");
  return { items: out, hosts };
}

async function readFiles(file: string): Promise<string[]> {
  const handle = await open(file, "r");
  try {
    const { bytesRead, buffer } = await handle.read(Buffer.alloc(2), 0, 2, 0);
    if (buffer.toString("latin1", 0, bytesRead) !== "PK") {
      if ((await handle.stat()).size > XML_MAX) throw new Error("too large");
      return [await readFile(file, "utf8")];
    }
  } finally {
    await handle.close();
  }
  const archive = await openArchive(file);
  const names = archive.files.map((f) => f.name).filter((n) => /\.xml$/i.test(n) && !n.startsWith("__MACOSX/") && !/(^|\/)\._/.test(n));
  const all: string[] = [];
  let room = XML_MAX;
  for (const name of names) {
    const data = await archive.read(name, room);
    room -= data.length;
    all.push(data.toString("utf8"));
  }
  return all;
}

const bare = (host: string) => host.toLowerCase().replace(/^www\./, "");
const plain = (html: string) => textOf(parseDocument(html).children as ChildNode[]).replace(/\s+/g, " ").trim();
const decoded = (name: string) => {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
};

export async function readWordPress(file: string): Promise<WordPressFile> {
  const all: Item[] = [];
  const hosts = new Set<string>();
  try {
    for (const xml of await readFiles(file)) {
      const read = items(xml);
      all.push(...read.items);
      for (const h of read.hosts) hosts.add(h);
    }
    if (hosts.size === 0) throw new Error("no .xml");
  } catch (error) {
    throw new NotWordPress(String(error));
  }
  const [host] = hosts;
  const field = (item: Item, name: string) => (item.fields.get(name) ?? "").trim();
  const type = (item: Item) => field(item, "wp:post_type");
  const uploads = new Uploads(all.filter((i) => type(i) === "attachment").map((i) => ({
    id: field(i, "wp:post_id"),
    parent: field(i, "wp:post_parent"),
    src: secure(field(i, "wp:attachment_url") || field(i, "guid"), hosts),
    alt: plain(i.meta.get("_wp_attachment_image_alt") ?? ""),
    caption: plain(field(i, "excerpt:encoded")),
  })));

  const out: WordPressFile = { essays: [], left: { pages: 0, empty: 0 }, host: host ?? null, linked: () => null };
  const places = new Map<string, string>();
  const seen = new Set<string>();
  for (const item of all) {
    const status = field(item, "wp:status");
    if (status === "trash" || status === "auto-draft" || status === "inherit") continue;
    if (type(item) === "page") out.left.pages++;
    if (type(item) !== "post") continue;
    const id = field(item, "wp:post_id");
    const key = field(item, "guid") || `${host}/?p=${id}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const source = field(item, "content:encoded");
    const { html, hidden } = wordPressHtml(source.length <= HTML_MAX ? source : "", { uploads, post: id, host: host ?? "", hosts, notes: item.meta.get("footnotes") });
    const cover = uploads.byId(item.meta.get("_thumbnail_id") ?? "")?.src || null;
    const pictures = picturesIn(html, WORDPRESS);
    if (!plain(html) && !pictures.length && !cover) {
      out.left.empty++;
      continue;
    }
    const date = written(field(item, "wp:post_date_gmt")) ?? written(field(item, "wp:post_date"));
    // private and with a password: only a few could read those
    const isOut = status === "publish" && !field(item, "wp:post_password") && date != null && Date.parse(date) <= Date.now();
    // Jetpack's newsletter: everybody, subscribers, or some kind of paying ones
    const access = item.meta.get("_jetpack_newsletter_access") || "everybody";
    const name = decoded(field(item, "wp:post_name")) || id || key;
    out.essays.push({
      key,
      title: plain(field(item, "title")) || "Untitled",
      subtitle: plain(field(item, "excerpt:encoded")) || null,
      name,
      date,
      forEveryone: access === "everybody" && status !== "private" && !field(item, "wp:post_password"),
      who: !isOut ? "draft" : access === "everybody" ? "public" : access === "subscribers" ? "subscribers" : "paying",
      html,
      cover,
      pictures,
      hidden,
    });
    const link = place(field(item, "link"));
    if (link) places.set(link, name);
    places.set(`?p=${id}`, name);
  }
  out.linked = (href) => {
    if (!URL.canParse(href) || !hosts.has(bare(new URL(href).host))) return null;
    return places.get(place(href) ?? "") ?? null;
  };
  return out;
}

/** The part of an address that says which post: "/2019/03/first-light", or "?p=12". */
function place(href: string): string | null {
  if (!URL.canParse(href)) return null;
  const url = new URL(href);
  const id = url.searchParams.get("p");
  if (id) return `?p=${id}`;
  return decoded(url.pathname).replace(/\/+$/, "") || null;
}

/** "0000-00-00 00:00:00" is a draft that never had a date. */
const written = (value: string) => (/^0000/.test(value) ? null : isoDate(value));

/** Old posts still say http:// for pictures on a site that has long been https://. */
function secure(src: string, hosts: Set<string>): string {
  if (!URL.canParse(src)) return "";
  const url = new URL(src);
  if (url.protocol === "http:" && (hosts.has(bare(url.host)) || /\.(wordpress|wp)\.com$/.test(url.host))) url.protocol = "https:";
  // WordPress.com makes a smaller copy when asked
  if (/\.wordpress\.com$/.test(url.host)) url.search = "";
  return url.href;
}

type Upload = { id: string; parent: string; src: string; alt: string; caption: string };

class Uploads {
  private ids: Map<string, Upload>;
  private sources: Set<string>;
  constructor(private all: Upload[]) {
    this.ids = new Map(all.map((u) => [u.id, u]));
    this.sources = new Set(all.map((u) => u.src));
  }
  byId = (id: string) => this.ids.get(id.trim());
  of = (post: string) => (post && post !== "0" ? this.all.filter((u) => u.parent === post && /\.(jpe?g|png|gif|webp|avif)$/i.test(u.src)) : []);
  /** the picture itself rather than one of the smaller copies: "tree-1024x768.jpg" -> "tree.jpg", when that is known to exist */
  whole(src: string): string {
    const stem = src.replace(/-\d+x\d+(\.\w+)$/, "$1");
    return [stem, stem.replace(/(\.\w+)$/, "-scaled$1")].find((s) => this.sources.has(s)) ?? src;
  }
}

/* ------------------------------------------------------------ a post's text */

type About = { uploads: Uploads; post: string; host: string; hosts: Set<string>; notes?: string };

/** What marks something without a place here, until the box below counts it. */
const LEFT_OUT = '<div class="left-out"></div>';
/** what members' plugins call the parts that not everyone could see */
const CLOSED = /member|restrict|private|paid|premium|subscri|log_?ged|login|protect|password|s2if|wlm_|mepr|pmpro|rcp_|hide|secret/i;
const SHORTCODE = /\[(\[?)(\/?)([a-zA-Z][\w-]*)((?:\s+(?:[\w-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s\]"']+)|"[^"]*"|[^\s\]"'=[]+))*)\s*\/?\](\]?)/g;
/** WordPress's own and the best known, which can stand alone and without anything set */
const KNOWN = /^(gallery|playlist|audio|video|embed|caption|wp_caption|contact-form.*|jetpack.*|sharing|toc|more|recent-posts|products?|woocommerce.*|instagram.*|mc4wp.*|wpforms|gravityforms?|ninja_form)$/;

const setting = (settings: string, name: string) => new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"']+))`, "i").exec(settings)?.slice(1).find((v) => v != null) ?? "";

/** Parts for some readers only, by the blocks and shortcodes that enclose them. */
function withoutClosed(html: string): { html: string; hidden: number } {
  let hidden = 0;
  let out = html.replace(/<!--\s*wp:(premium-content\/container)\b[^]*?<!--\s*\/wp:\1\s*-->/g, () => (hidden++, ""));
  // what follows Jetpack's paywall was only for subscribers
  out = out.replace(/<!--\s*wp:jetpack\/paywall\b[^]*$/, () => (hidden++, ""));
  out = out.replace(/\[([a-zA-Z][\w-]*)(?:\s[^\]]*)?\](?!\])[^]*?\[\/\1\]/g, (all, name: string) => (CLOSED.test(name) ? (hidden++, "") : all));
  return { html: out, hidden };
}

function gallery(settings: string, { uploads, post }: About): string {
  const ids = setting(settings, "ids") || setting(settings, "include");
  const pictures = ids ? ids.split(",").flatMap((id) => uploads.byId(id) ?? []) : uploads.of(post);
  return pictures.map((u) => `<figure><img src="${esc(u.src)}" alt="${esc(u.alt)}">${u.caption ? `<figcaption>${esc(u.caption)}</figcaption>` : ""}</figure>`).join("");
}

function withoutShortcodes(html: string, about: About): string {
  const closed = new Set([...html.matchAll(/\[\/([a-zA-Z][\w-]*)\]/g)].map((m) => m[1]));
  // code is shown as it is
  return html
    .split(/(<pre\b[^]*?<\/pre>|<code\b[^]*?<\/code>)/i)
    .map((part, i) => {
      if (i % 2) return part;
      return part
        .replace(/(?<!\[)\[(wp_)?caption\b([^\]]*)\]([^]*?)\[\/\1caption\]/g, (_, __, settings: string, inner: string) => {
          const picture = /^\s*(?:<a\b[^>]*>\s*)?<img\b[^>]*>(?:\s*<\/a>)?/i.exec(inner)?.[0] ?? "";
          // older ones have the words among the settings
          const words = inner.slice(picture.length).trim() || setting(settings, "caption");
          return `\n\n<figure>${picture}${words ? `<figcaption>${words}</figcaption>` : ""}</figure>\n\n`;
        })
        .replace(/(?<!\[)\[embed\b[^\]]*\]([^]*?)\[\/embed\]/g, (_, address: string) => `\n\n${address.trim()}\n\n`)
        .replace(/(?<!\[)\[(audio|video|playlist)\b[^\]]*\](?:\s*\[\/\1\])?/g, `\n\n${LEFT_OUT}\n\n`)
        .replace(/(?<!\[)\[gallery\b([^\]]*)\]/g, (_, settings: string) => `\n\n${gallery(settings, about)}\n\n`)
        .replace(SHORTCODE, (all, extra: string, _end, name: string, settings: string, after: string) => {
          if (extra && after) return all.slice(1, -1); // written to be read: [[like this]]
          // "[sic]" is her own; a shortcode is known, has settings, or has an end
          return KNOWN.test(name) || closed.has(name) || /=/.test(settings) ? "" : all;
        });
    })
    .join("");
}

const BLOCK = /^(p|h[1-6]|ul|ol|dl|div|blockquote|figure|pre|hr|table|section|article|aside|header|footer|details|address|form|iframe|video|audio|script|style)$/;
const INNER = /^(div|blockquote|section|article|aside)$/;

/** Blank lines as paragraphs, and single ones as line breaks, as WordPress shows older posts. */
function paragraphs(html: string): string {
  const out: string[] = [];
  let line = "";
  const flush = () => {
    const words = line.trim();
    line = "";
    if (!words) return;
    // an address on a line of its own was a player
    if (/^https?:\/\/[^\s<]+$/.test(words)) out.push(address(words));
    else out.push(`<p>${words.replace(/\s*(<br\s*\/?>)\s*\n|\n/g, (_, br) => br ?? "<br>")}</p>`);
  };
  for (const node of parseDocument(html, { withStartIndices: true, withEndIndices: true }).children as ChildNode[]) {
    const source = html.slice(node.startIndex!, node.endIndex! + 1);
    if (isText(node)) {
      const [first, ...rest] = source.split(/\n[^\S\n]*\n\s*/);
      line += first;
      for (const part of rest) {
        flush();
        line = part;
      }
    } else if (!isTag(node)) {
      // <!-- wp:… --> and <!--more-->
      flush();
    } else if (BLOCK.test(node.name)) {
      flush();
      const first = node.children[0];
      const last = node.children.at(-1);
      if (INNER.test(node.name) && first && last) {
        out.push(html.slice(node.startIndex!, first.startIndex!) + paragraphs(html.slice(first.startIndex!, last.endIndex! + 1)) + `</${node.name}>`);
      } else out.push(source);
    } else line += source;
  }
  flush();
  return out.join("");
}

function address(href: string): string {
  const to = href.replace(/&#0?38;|&amp;/g, "&");
  if (!URL.canParse(to)) return `<p>${href}</p>`;
  const site = new URL(to).hostname.replace(/^(www|m|open)\./, "");
  const title = /^(youtube\.com|youtu\.be)$/.test(site) ? "Watch on YouTube" : site === "vimeo.com" ? "Watch on Vimeo" : site === "spotify.com" ? "Listen on Spotify" : to;
  return `<p><a href="${esc(to)}">${esc(title)}</a></p>`;
}

/** The footnotes block keeps its notes beside the post, by the key each number has. The links are named as lib/footnotes knows them. */
function footnotes(html: string, stored: string | undefined): string {
  if (!stored || !/data-fn=/.test(html)) return "";
  try {
    const notes = (JSON.parse(stored) as { id?: unknown; content?: unknown }[]).filter((n) => typeof n?.id === "string" && typeof n.content === "string" && /^[\w-]+$/.test(n.id as string));
    return notes.length ? `<ol>${notes.map((n) => `<li>${n.content} <a class="note-back" href="#fn-${n.id}-link">\u21a9</a></li>`).join("")}</ol>` : "";
  } catch {
    return "";
  }
}

function wordPressHtml(source: string, about: About): { html: string; hidden: number } {
  const { html: seen, hidden } = withoutClosed(source.replace(/\r\n?/g, "\n"));
  let html = paragraphs(withoutShortcodes(seen, about)) + footnotes(seen, about.notes);
  html = html
    .replace(/(\s(?:src|href)=["'])\/(?!\/)/g, `$1https://${about.host}/`)
    .replace(/(<img\b[^>]*?\ssrc=)(["'])(.*?)\2/gi, (_, start: string, quote: string, src: string) => {
      const full = about.uploads.whole(secure(src.replace(/&#0?38;|&amp;/g, "&").replace(/^\/\//, "https://"), about.hosts));
      return `${start}${quote}${esc(full)}${quote}`;
    });
  return { html, hidden };
}

const words = (el: Element | undefined) => (el ? textOf(el.children).replace(/\s+/g, " ").trim() : "");

function box(el: Element, { linkLine, figureOf, each, leaveOut }: Kit): string | null {
  const cls = classOf(el);
  if (has(el, "left-out") || el.name === "video" || el.name === "audio" || has(el, "wp-block-file")) return leaveOut();
  // share buttons and related posts that plugins wrote into the text itself
  if (/(^|\s)(sharedaddy|jp-relatedposts|wp-block-jetpack-(subscriptions|contact-form)|wp-block-search)(\s|$)/.test(cls)) return "";
  if (el.name === "iframe") {
    const src = web(el.attribs.src?.replace(/^\/\//, "https://"));
    return src && URL.canParse(src) ? linkLine(...player(src)) : "";
  }
  const under = () => {
    const caption = words(el.children.filter(isTag).find((e) => e.name === "figcaption"));
    return caption ? `<p><em>${esc(caption)}</em></p>` : "";
  };
  const rest = () => el.children.filter((c) => !(isTag(c) && c.name === "figcaption"));
  if (has(el, "wp-block-embed")) {
    const href = textOf(rest()).trim();
    return (/^https?:\/\/\S+$/.test(href) ? addressLine(href, linkLine) : each(rest())) + under();
  }
  if (has(el, "wp-block-gallery") || has(el, "blocks-gallery-grid")) {
    const each = [...inside(el.children)];
    const figures = each.filter((e) => e.name === "figure" && !find(e, (c) => c.name === "figure"));
    return (figures.length ? figures : each.filter((e) => e.name === "img")).map(figureOf).join("") + under();
  }
  // a table, a quote or code with words under it
  if (el.name === "figure" && !find(el, (e) => e.name === "img")) {
    const quote = has(el, "wp-block-pullquote") ? each(rest()).replace("<blockquote>", '<blockquote data-pull="true">') : each(rest());
    return quote + under();
  }
  if (el.name === "cite" && el.parent && isTag(el.parent) && el.parent.name === "blockquote") return `<p>${each(el.children)}</p>`;
  if (el.name === "summary") return `<p><strong>${each(el.children)}</strong></p>`;
  if (has(el, "wp-block-verse")) return `<p>${each(el.children).trim().replace(/\n/g, "<br>")}</p>`;
  if (el.name === "a") {
    if (/(^|\s)(wp-block-button__link|wp-block-file__button)(\s|$)/.test(cls)) return web(el.attribs.href) ? linkLine(web(el.attribs.href), words(el)) : "";
    if (has(el, "note-back")) return `<a href="${esc(el.attribs.href)}">\u21a9</a>`;
  }
  if (el.name === "sup" && el.attribs["data-fn"]) return `<a href="#fn-${esc(el.attribs["data-fn"])}">${esc(words(el))}</a>`;
  if (el.name === "tr") {
    // there are no tables in essays here: a row becomes a line
    const cells = el.children.flatMap((c) => (isTag(c) && (c.name === "td" || c.name === "th") ? [each(c.children).trim()] : []));
    return cells.some(Boolean) ? `<p>${cells.join(" | ")}</p>` : "";
  }
  return null;
}

function addressLine(href: string, linkLine: Kit["linkLine"]): string {
  const title = /<a [^>]*>([^]*)<\/a>/.exec(address(href))?.[1] ?? "";
  return linkLine(href, title === esc(href) ? href : title);
}

export const WORDPRESS: Service = { box };
