/**
 * Reads Ghost's export (Settings, Import/Export): export.json inside a .zip,
 * or that file by itself, as older versions made it. It is a copy of Ghost's
 * database: only its posts are looked at, never the staff or settings that
 * are in there too. A full export has the pictures as well, in
 * content/images; others have only the words. Picture addresses begin with
 * __GHOST_URL__, so without them we have to ask her for the site's address.
 */
import { open } from "node:fs/promises";
import { openArchive, type Archive } from "@/lib/importing/archive";
import { picturesIn, web } from "@/lib/importing/essay-html";
import { forReaders, GHOST } from "@/lib/importing/ghost-html";
import { isoDate } from "@/lib/importing/substack";

const JSON_MAX = 300 * 1024 * 1024;
const HTML_MAX = 5 * 1024 * 1024;
/** stands for the site until she has told us its address */
export const SOMEWHERE = "ghost-site.invalid";

export type GhostEssay = {
  /** Ghost's own id for the post, the same in every export */
  key: string;
  title: string;
  subtitle: string | null;
  /** the end of its address: example.com/{name}/ */
  name: string;
  date: string | null;
  forEveryone: boolean;
  who: "public" | "subscribers" | "paying" | "draft";
  html: string;
  cover: string | null;
  coverCaption: string | null;
  pictures: string[];
  /** parts only some of its readers could see */
  hidden: number;
};

export type GhostFile = {
  essays: GhostEssay[];
  left: { pages: number; empty: number };
  /** where the site seems to be: a guess for her to check */
  site: string | null;
  /** the ghost.io address, which works beside a domain of her own */
  first: string | null;
  /** a picture that came along in the zip, by its address */
  picture: (src: string) => (() => Promise<Buffer>) | null;
};

export class NotGhost extends Error {}

type Json = Record<string, unknown>;
const object = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const rows = (v: unknown): Json[] => (Array.isArray(v) ? v.map(object) : []);
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const yes = (v: unknown) => v === true || v === 1 || v === "1";

const inSite = (address: string) => /\/content\/(?:images|media)\/(.+)$/.exec(address.replace(/[?#].*$/, ""))?.[0] ?? null;
/** the picture itself rather than one of the smaller copies Ghost makes */
export const wholePicture = (address: string) => address.replace(/(\/content\/images)\/size\/w\d+(?:h\d+)?(?:\/format\/\w+)?\//, "$1/");

/** "%C3%A5.jpg" -> "å.jpg" */
function plainName(address: string): string {
  try {
    return decodeURIComponent(address);
  } catch {
    return address;
  }
}

/** Whole addresses instead of "__GHOST_URL__/…" and "/…". */
function placed(html: string, site: string): string {
  return html.replaceAll("__GHOST_URL__", `https://${site}`).replace(/(\s(?:src|href)=["'])\/(?!\/)/g, `$1https://${site.split("/")[0]}/`);
}

async function firstByte(file: string): Promise<string> {
  const handle = await open(file, "r");
  try {
    const { bytesRead, buffer } = await handle.read(Buffer.alloc(16), 0, 16, 0);
    return buffer.toString("utf8", 0, bytesRead).replace(/^\uFEFF/, "").trimStart().slice(0, 1);
  } finally {
    await handle.close();
  }
}

async function readData(file: string): Promise<{ data: Json; archive: Archive | null; first: string | null }> {
  let archive: Archive | null = null;
  let source: string;
  let first: string | null = null;
  if ((await firstByte(file)) === "{") {
    const handle = await open(file, "r");
    try {
      if ((await handle.stat()).size > JSON_MAX) throw new Error("too large");
      source = await handle.readFile("utf8");
    } finally {
      await handle.close();
    }
  } else {
    archive = await openArchive(file);
    // "export.json", or "lea.ghost.2024-05-01-10-00-00.json" zipped by hand
    const names = archive.files.map((f) => f.name).filter((n) => /\.json$/.test(n) && !n.startsWith("__MACOSX/") && !/(^|\/)\._/.test(n) && !/(^|\/)(themes|content)\//.test(n));
    const name = names.find((n) => /(^|\/)export\.json$/.test(n)) ?? names.find((n) => /ghost/i.test(n)) ?? names[0];
    if (!name) throw new Error("no .json");
    source = (await archive.read(name, JSON_MAX)).toString("utf8");
    const about = name.replace(/[^/]*$/, "metadata.json");
    if (archive.files.some((f) => f.name === about)) {
      try {
        first = cleanSite(text(object(JSON.parse((await archive.read(about, 1024 * 1024)).toString("utf8"))).url));
      } catch {
        // only a hint
      }
    }
  }
  const all = object(JSON.parse(source.replace(/^\uFEFF/, "")));
  const data = object((Array.isArray(all.db) ? object(all.db[0]) : all).data);
  if (!Array.isArray(data.posts)) throw new Error("no posts");
  return { data, archive, first };
}

/** The address her essays use for each other: the one she knows, also when the export only says maja.ghost.io. */
function ownAddress(posts: Json[]): string | null {
  const names = new Set(posts.map((p) => text(p.slug)).filter(Boolean));
  const seen = new Map<string, number>();
  for (const post of posts) {
    for (const [, href] of text(post.html).matchAll(/\shref="(https?:\/\/[^"]+)"/g)) {
      if (!URL.canParse(href)) continue;
      const url = new URL(href);
      if (names.has(url.pathname.split("/").filter(Boolean).at(-1) ?? "")) seen.set(url.host, (seen.get(url.host) ?? 0) + 1);
    }
  }
  const [most] = [...seen].sort((a, b) => b[1] - a[1]);
  // a single link can be to someone else's essay with the same name
  return most && most[1] > 1 ? cleanSite(most[0]) : null;
}

export async function readGhost(file: string, site = SOMEWHERE): Promise<GhostFile> {
  let read: Awaited<ReturnType<typeof readData>>;
  try {
    read = await readData(file);
  } catch (error) {
    throw new NotGhost(String(error));
  }
  const { data, archive, first } = read;
  const files = new Map<string, string>();
  for (const f of archive?.files ?? []) {
    const at = inSite(`/${f.name}`);
    // a Mac writes å as two characters in file names
    if (at && !f.name.startsWith("__MACOSX/")) files.set(at.normalize("NFC"), f.name);
  }
  const meta = new Map(rows(data.posts_meta).map((m) => [String(m.post_id), m]));

  const out: GhostFile = {
    essays: [],
    left: { pages: 0, empty: 0 },
    site: ownAddress(rows(data.posts)) ?? first,
    first,
    picture: (src) => {
      const at = inSite(src);
      const name = at && (files.get(at.normalize("NFC")) ?? files.get(plainName(at).normalize("NFC")));
      return archive && name ? () => archive.read(name, HTML_MAX * 4) : null;
    },
  };
  for (const post of rows(data.posts)) {
    const key = text(post.uuid) || String(post.id ?? "");
    if (!key) continue;
    if (post.type === "page" || yes(post.page)) {
      out.left.pages++;
      continue;
    }
    const access = text(post.visibility) || "public";
    // anything else, such as a paid tier, counts as paid: never more public than it was
    const readers = access === "public" ? "everyone" : access === "members" ? "members" : "paying";
    const raw = text(post.html);
    const plain = raw ? "" : text(post.plaintext);
    const source = raw || plain.split(/\n{2,}/).filter(Boolean).map((p) => `<p>${p.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`).join("");
    const { html, hidden } = forReaders(source.length <= HTML_MAX ? placed(source, site) : "", readers);
    const cover = web(wholePicture(placed(text(post.feature_image) || text(post.image), site).replace(/^\/(?!\/)/, `https://${site.split("/")[0]}/`))) || null;
    const pictures = [...new Set(picturesIn(html, GHOST).map(wholePicture))];
    if (!html.replace(/<[^>]*>/g, "").trim() && !pictures.length && !cover) {
      out.left.empty++;
      continue;
    }
    const date = isoDate(post.published_at);
    const status = text(post.status);
    // "sent" went out by email and was never on the site
    const isOut = (status === "published" || status === "sent") && date != null && Date.parse(date) <= Date.now();
    out.essays.push({
      key,
      title: text(post.title) || "Untitled",
      subtitle: text(post.custom_excerpt) || null,
      name: text(post.slug) || key,
      // a scheduled one hasn't been out yet: it is as old as its writing
      date: isOut ? date : isoDate(post.created_at),
      forEveryone: readers === "everyone" && status !== "sent",
      who: !isOut ? "draft" : readers === "paying" ? "paying" : readers === "everyone" && status === "published" ? "public" : "subscribers",
      html,
      cover,
      coverCaption: text(meta.get(String(post.id))?.feature_image_caption).replace(/<[^>]*>/g, "").trim() || null,
      pictures,
      hidden,
    });
  }
  return out;
}

/** Which post a link on her old site goes to: "example.com/2024/05/first-light/" -> first-light */
export function ghostLink(href: string, site: string): string | null {
  if (!URL.canParse(href)) return null;
  const url = new URL(href);
  const host = (h: string) => h.toLowerCase().replace(/^www\./, "");
  if (host(url.host) !== host(site.split("/")[0])) return null;
  return url.pathname.split("/").filter(Boolean).at(-1) ?? null;
}

/** "https://www.example.com/blog/" -> www.example.com/blog */
export function cleanSite(value: string): string | null {
  const site = value.trim().replace(/^https?:\/\//i, "").replace(/[?#].*$/, "").replace(/\/(ghost\/?)?$/, "").toLowerCase();
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[\w-]+)*$/.test(site) ? site : null;
}
