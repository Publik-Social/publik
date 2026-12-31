/**
 * Verified website links: a site listed on a profile gets the badge when it
 * links back to that profile with rel="me", the way Mastodon checks it. It
 * says the same person or team runs both, not who they are.
 *
 * Publik looks for itself, also for people elsewhere: what their server says
 * about its own links (verified_at) counts for nothing here. The exact page
 * listed is read, so github.com/anna proves that page and not github.com.
 */
import { db, setUpTables } from "@/db/client";
import { readMeLinks } from "@/lib/blog-feed";
import { config } from "@/lib/config";
import { fieldLink } from "@/lib/profile-links";

setUpTables(() => {
  db.exec(`
CREATE TABLE IF NOT EXISTS link_checks (
  profile     TEXT NOT NULL,
  url         TEXT NOT NULL,
  -- 'yes' it links back · 'no' it doesn't · 'silent' it couldn't be read
  answer      TEXT NOT NULL,
  -- when it last linked back; NULL once it was read without the link
  linked_at   TEXT,
  -- it has linked back at some time, so her settings can say it stopped
  ever_linked INTEGER NOT NULL DEFAULT 0,
  checked_at  TEXT NOT NULL,
  PRIMARY KEY (profile, url)
);
`);
});

const DAY = 86_400_000;
/** a site that didn't answer is asked again sooner */
const RETRY_MS = 3_600_000;
/** a site that is down keeps its badge this long */
const KEEP_MS = 7 * DAY;
/** checks of people nobody has looked at since are forgotten */
const FORGET_MS = 90 * DAY;

type Field = { name: string; value: string };
type Row = { answer: "yes" | "no" | "silent"; linked_at: string | null; ever_linked: number; checked_at: string };
/** Someone whose links are checked: their actor's address, and the page people see. */
export type LinkOwner = { actorUri: string; url: string | null };

/** What her settings say under a link. */
export type LinkState = "linked" | "missing" | "stopped" | "silent";

const rowOf = (profile: string, url: string) =>
  db.prepare("SELECT answer, linked_at, ever_linked, checked_at FROM link_checks WHERE profile = ? AND url = ?").get(profile, url) as Row | undefined;

const fresh = (row: Row | undefined) => row != null && Date.now() - Date.parse(row.checked_at) < (row.answer === "silent" ? RETRY_MS : DAY);

/** Two addresses of one page: http or https, with or without the last slash. */
function pageKey(address: string): string | null {
  try {
    const u = new URL(address);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.host + u.pathname.replace(/\/+$/, "") + u.search;
  } catch {
    return null;
  }
}

async function check(owner: LinkOwner, url: string): Promise<void> {
  const before = rowOf(owner.actorUri, url);
  const found = await readMeLinks(url);
  const theirs = new Set([owner.actorUri, owner.url].flatMap((a) => (a && pageKey(a)) || []));
  const answer: Row["answer"] = found === "silent" ? "silent" : found.some((href) => theirs.has(pageKey(href) ?? "")) ? "yes" : "no";
  const now = new Date();
  const kept = answer === "silent" && before?.linked_at && now.getTime() - Date.parse(before.linked_at) < KEEP_MS ? before.linked_at : null;
  db.prepare("INSERT OR REPLACE INTO link_checks (profile, url, answer, linked_at, ever_linked, checked_at) VALUES (?, ?, ?, ?, ?, ?)").run(
    owner.actorUri,
    url,
    answer,
    answer === "yes" ? now.toISOString() : kept,
    answer === "yes" || before?.ever_linked ? 1 : 0,
    now.toISOString(),
  );
}

/** The addresses among their links that carry the badge, and those due for a look (checkLinks, after the page). */
export function verifiedLinks(owner: LinkOwner, fields: Field[]): { verified: string[]; due: string[] } {
  const urls = [...new Set(fields.flatMap((f) => fieldLink(f.value)?.href ?? []))];
  const rows = urls.map((url) => ({ url, row: rowOf(owner.actorUri, url) }));
  return { verified: rows.filter((r) => r.row?.linked_at).map((r) => r.url), due: rows.filter((r) => !fresh(r.row)).map((r) => r.url) };
}

export async function checkLinks(owner: LinkOwner, urls: string[]): Promise<void> {
  db.prepare("DELETE FROM link_checks WHERE checked_at < ?").run(new Date(Date.now() - FORGET_MS).toISOString());
  await Promise.all(urls.map((url) => check(owner, url)));
}

/* ---------- her own links, for Settings ---------- */

/** What a site has to link to. With its last slash: Mastodon compares letter by letter. */
export const ownAddress = () => `${config.origin}/`;
const me = (): LinkOwner => ({ actorUri: `${config.origin}/users/${config.handle}`, url: ownAddress() });

function stateOf(row: Row | undefined): LinkState | null {
  if (!row) return null;
  if (row.answer === "silent") return row.linked_at ? "linked" : "silent";
  return row.answer === "yes" ? "linked" : row.ever_linked ? "stopped" : "missing";
}

/** What is known now; null when it's due for another look. */
export function ownLinkState(value: string): LinkState | null {
  const url = fieldLink(value)?.href;
  const row = url ? rowOf(me().actorUri, url) : undefined;
  return fresh(row) ? stateOf(row) : null;
}

export async function checkOwnLink(value: string): Promise<LinkState | null> {
  const url = fieldLink(value)?.href;
  if (!url) return null;
  await check(me(), url);
  return stateOf(rowOf(me().actorUri, url));
}
