/**
 * Reads the .zip Substack makes under Settings > Import / Export:
 *
 *   posts.csv                    one row per post: date, title, who could read it
 *   posts/<id>.<name>.html       the words, sometimes named <id>_<name>.html
 *
 * and, beside them, lists of subscribers and who opened what, which are
 * never looked at. Pictures aren't in the file, only their addresses.
 */
import { listZip, readZipEntry, type ZipEntry } from "@/lib/zip";
import { parseCsv } from "@/lib/importing/csv";
import { linksIn, picturesIn } from "@/lib/importing/essay-html";
import { SUBSTACK } from "@/lib/importing/substack-html";
import { slugify } from "@/lib/articles";

const CSV_MAX = 50 * 1024 * 1024;
const HTML_MAX = 5 * 1024 * 1024;

/** public: anyone could read it. subscribers: free, but only by email sign-up. */
export type SubstackEssay = {
  /** Substack's own number for the post, the same in every download */
  key: string;
  title: string;
  subtitle: string | null;
  /** the end of its address: substack.com/p/{name} */
  name: string;
  date: string | null;
  /** meant for everyone, also when it isn't published */
  forEveryone: boolean;
  who: "public" | "subscribers" | "paying" | "draft";
  html: string;
  pictures: string[];
};

export type SubstackFile = {
  essays: SubstackEssay[];
  left: { podcasts: number; threads: number; pages: number; empty: number };
  /** the Substack's own address, guessed from links between the essays */
  host: string | null;
};

export class NotSubstack extends Error {}

const truthy = (v: string | undefined) => /^(true|1)$/i.test(v?.trim() ?? "");

/** A date from a download: ISO, "2021-03-04 10:00:00", or milliseconds. */
export function isoDate(value: unknown): string | null {
  const v = String(value ?? "").trim();
  if (!v) return null;
  if (/^\d{12,13}$/.test(v)) return new Date(Number(v)).toISOString();
  // written in UTC, sometimes without saying so
  const time = Date.parse(/[zZ]$|[+-]\d\d:?\d\d$/.test(v) ? v : `${v.replace(" ", "T")}${v.includes(":") ? "Z" : ""}`);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function whoOf(row: Record<string, string>, date: string | null): SubstackEssay["who"] {
  if (!truthy(row.is_published) || !date || Date.parse(date) > Date.now()) return "draft";
  const audience = row.audience?.trim().toLowerCase();
  if (audience === "everyone" || !audience) return "public";
  // anything else unknown counts as paid: never more public than it was
  return audience === "only_free" ? "subscribers" : "paying";
}

export async function readSubstack(file: string): Promise<SubstackFile> {
  let entries: ZipEntry[];
  try {
    entries = await listZip(file);
  } catch {
    throw new NotSubstack("not a zip");
  }
  // a Mac that opened and zipped it again adds a folder, and "__MACOSX" copies of every file
  entries = entries.filter((e) => !e.name.startsWith("__MACOSX/") && !/(^|\/)\._/.test(e.name));
  const list = entries.find((e) => /(^|\/)posts\.csv$/.test(e.name));
  if (!list) throw new NotSubstack("no posts.csv");
  const rows = parseCsv((await readZipEntry(file, list, CSV_MAX)).toString("utf8"));
  if (rows.length && !("post_id" in rows[0])) throw new NotSubstack("posts.csv has no post_id");

  const texts = new Map<string, ZipEntry>();
  for (const e of entries) {
    const m = /(?:^|\/)posts\/(\d+)[._][^/]*\.html$/.exec(e.name);
    if (m && !texts.has(m[1])) texts.set(m[1], e);
  }

  const out: SubstackFile = { essays: [], left: { podcasts: 0, threads: 0, pages: 0, empty: 0 }, host: null };
  const seen = new Set<string>();
  for (const row of rows) {
    const [, key, rest] = /^(\d+)(?:[._](.*))?$/.exec(row.post_id?.trim() ?? "") ?? [];
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const type = row.type?.trim().toLowerCase();
    if (type === "podcast") out.left.podcasts++;
    else if (type === "thread" || type === "restack") out.left.threads++;
    else if (type === "page") out.left.pages++;
    else {
      const entry = texts.get(key);
      const html = entry && entry.size <= HTML_MAX ? (await readZipEntry(file, entry, HTML_MAX)).toString("utf8") : "";
      const pictures = picturesIn(html, SUBSTACK);
      const words = html.replace(/<[^>]*>/g, "").trim();
      const title = row.title?.trim() || (rest ?? "").replace(/-/g, " ").trim();
      if (!words && !pictures.length) {
        out.left.empty++;
        continue;
      }
      const date = isoDate(row.post_date);
      out.essays.push({
        key,
        title: title || "Untitled",
        subtitle: row.subtitle?.trim() || null,
        name: rest?.trim() || slugify(title),
        date,
        forEveryone: /^(everyone)?$/i.test(row.audience?.trim() ?? ""),
        who: whoOf(row, date),
        html,
        pictures,
      });
    }
  }
  out.host = guessHost(out.essays);
  return out;
}

/** "lea.substack.com/p/first-light" -> its site and the post's name */
export function substackLink(href: string): { host: string; name: string } | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const name = /^\/p\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  return name ? { host: url.hostname.toLowerCase().replace(/^www\./, ""), name } : null;
}

/** The site most of the essays' links to each other go to. */
function guessHost(essays: SubstackEssay[]): string | null {
  const names = new Set(essays.map((e) => e.name));
  const hits = new Map<string, Set<string>>();
  for (const e of essays) {
    for (const href of linksIn(e.html, SUBSTACK)) {
      const to = substackLink(href);
      if (to && names.has(to.name)) hits.set(to.host, (hits.get(to.host) ?? new Set()).add(to.name));
    }
  }
  return [...hits].sort((a, b) => b[1].size - a[1].size)[0]?.[0] ?? null;
}
