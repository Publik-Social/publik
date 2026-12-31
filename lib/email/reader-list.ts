/**
 * Reads the people out of a list of email subscribers: a CSV file from any
 * newsletter service, or the .zip Substack or Ghost makes, which has one inside.
 * Services name their columns differently, so this looks for the column that
 * holds addresses, and leaves out everyone the file says no longer gets email.
 */
import { open, readFile, stat } from "node:fs/promises";
import { cleanEmail } from "@/lib/email/address";
import type { ListedReader } from "@/lib/email/readers";
import { csvRows } from "@/lib/importing/csv";
import { listZip, readZipEntry } from "@/lib/zip";

const LIST_MAX = 30 * 1024 * 1024;

export class NoList extends Error {}

export type ReaderList = {
  people: ListedReader[];
  /** the file says they unsubscribed, bounced or never confirmed */
  stopped: number;
  /** not an email address */
  unreadable: number;
};

const plain = (s: string) => s.trim().toLowerCase().replace(/[\s-]+/g, "_");

const EMAIL = new Set(["email", "email_address", "e_mail", "e_mail_address", "subscriber_email", "e_post", "e_postadress", "epost"]);
/** the word in the cell says whether they still get email */
const STATE = new Set(["status", "state", "subscription_status", "email_status", "subscriber_status", "email_marketing_status"]);
const STOPPED = /unsub|bounce|clean|complain|spam|inactive|cancel|pending|unconfirmed|not_confirmed|suppress|block|delet|invalid|non_subscribed|never_subscribed/;
/** yes means they don't get email */
const NOT = new Set(["email_disabled", "unsubscribed", "bounced", "deleted", "blocked"]);
/** no means they don't get email */
const YES = new Set(["subscribed", "subscribed_to_emails", "email_enabled", "confirmed"]);
/** a date here means they left */
const LEFT = new Set(["unsub_time", "clean_time", "unsubscribed_at", "deleted_at", "bounced_at"]);
const SINCE = ["created_at", "subscribed_at", "subscribed", "optin_time", "confirm_time", "signup_date", "start_date", "subscription_date", "subscribed_on"];

const isNo = (v: string) => /^(false|0|no|n)$/i.test(v);

function date(value: string | undefined): string | null {
  const time = value && /\d{4}/.test(value) ? Date.parse(value) : NaN;
  return time > Date.UTC(1995, 0) && time <= Date.now() ? new Date(time).toISOString() : null;
}

function stopped(names: string[], row: string[]): boolean {
  return names.some((name, i) => {
    const v = (row[i] ?? "").trim();
    if (!v) return false;
    if (STATE.has(name)) return STOPPED.test(plain(v));
    if (NOT.has(name)) return !isNo(v);
    if (YES.has(name)) return isNo(v);
    return LEFT.has(name);
  });
}

/** Null when no column holds addresses. */
export function readList(text: string): ReaderList | null {
  const first = text.replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0];
  // a comma in most of the world, a semicolon from Excel in much of Europe
  const comma = [",", ";", "\t"].reduce((a, b) => (first.split(b).length > first.split(a).length ? b : a));
  const rows = csvRows(text, comma);
  if (!rows.length) return null;
  // some files are only addresses, with no names above the columns
  const bare = rows[0].some((cell) => cleanEmail(cell));
  const names = bare ? [] : rows[0].map(plain);
  const at = bare ? rows[0].findIndex((cell) => cleanEmail(cell)) : names.findIndex((name) => EMAIL.has(name));
  if (at < 0) return null;
  const since = SINCE.map((name) => names.indexOf(name)).filter((i) => i >= 0);

  const out: ReaderList = { people: [], stopped: 0, unreadable: 0 };
  const seen = new Set<string>();
  const gone = new Set<string>();
  const found: ListedReader[] = [];
  for (const row of bare ? rows : rows.slice(1)) {
    if (!row.some((cell) => cell.trim())) continue;
    const email = cleanEmail(row[at] ?? "");
    if (!email) out.unreadable++;
    else if (stopped(names, row)) gone.add(email);
    else if (!seen.has(email)) {
      seen.add(email);
      found.push({ email, since: since.map((i) => date(row[i])).find(Boolean) ?? null });
    }
  }
  // listed twice, and one of them says stop: stop
  out.people = found.filter((p) => !gone.has(p.email));
  out.stopped = gone.size;
  return out;
}

/** Substack's zip has the list beside posts.csv, as "email_list.<name>.csv"; Ghost's has members.csv. The lists under posts/ say who opened what. */
async function* zipLists(file: string): AsyncGenerator<string> {
  const entries = (await listZip(file)).filter(
    (e) => !e.name.startsWith("__MACOSX/") && !/(^|\/)(\._|posts\/)/.test(e.name) && /(^|\/)(email_list|email-list|subscribers?|members)[^/]*\.csv$/i.test(e.name),
  );
  for (const entry of entries) {
    yield (await readZipEntry(file, entry, LIST_MAX)).toString("utf8");
  }
}

/** The text of every list in a file: the file itself, or those in a .zip. Throws NoList when it can't be read. */
export async function* listTexts(file: string): AsyncGenerator<string> {
  const handle = await open(file, "r");
  const start = Buffer.alloc(2);
  try {
    await handle.read(start, 0, 2, 0);
  } finally {
    await handle.close();
  }
  if (start.toString("latin1") === "PK") {
    try {
      yield* zipLists(file);
    } catch {
      throw new NoList("damaged zip");
    }
  } else {
    if ((await stat(file)).size > LIST_MAX) throw new NoList("too large for a list");
    const data = await readFile(file);
    // Excel's "Unicode text" is UTF-16
    yield new TextDecoder(data[0] === 0xff && data[1] === 0xfe ? "utf-16le" : "utf-8").decode(data);
  }
}

/** Throws NoList when the file has no list of addresses in it. */
export async function readListFile(file: string): Promise<ReaderList> {
  let list: ReaderList | null = null;
  for await (const text of listTexts(file)) if ((list = readList(text))) break;
  if (!list || (!list.people.length && !list.stopped)) throw new NoList("no addresses");
  return list;
}
