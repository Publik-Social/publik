/**
 * Starter packs: hand-picked lists of people to follow, so a new Publik
 * doesn't start with an empty feed (the idea Bluesky made popular).
 *
 * Three kinds, one shape (StarterPack):
 * - picks: curated lists that ship with Publik (lib/starter-packs.json)
 * - her own: packs she makes from people she follows, public at
 *   /packs/<slug> and as JSON at /api/packs/<slug> (starter_packs table)
 * - someone else's: another Publik's pack, opened from its link
 *
 * The picks ship with Publik in lib/starter-packs.json and arrive with
 * updates, so every copy gets the same curated lists. Format:
 *
 *   { "packs": [ {
 *       "slug": "writers",                       // used in the address, a-z 0-9 -
 *       "title": "Writers and essayists",
 *       "description": "One or two sentences.",
 *       "people": [
 *         { "handle": "@name@example.social", "name": "Their name", "about": "One line on why." }
 *       ] } ] }
 *
 * Only slug, title and people[].handle are required. Anything malformed is
 * skipped rather than breaking the page. A pick can instead carry
 * "link": "https://their.site/packs/<slug>" to show another Publik's pack
 * live (see livePicks below).
 */
import raw from "@/lib/starter-packs.json";
import { db } from "@/db/client";
import { config } from "@/lib/config";
import { mayFetch } from "@/lib/remote-follow";

export type PackPerson = { handle: string; name: string | null; about: string | null };
export type StarterPack = { slug: string; title: string; description: string | null; people: PackPerson[] };

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** "name@host", "@name@host" or "acct:name@host" → "@name@host"; anything else → null */
export function normalizeHandle(v: unknown): string | null {
  const s = str(v)?.replace(/^acct:/i, "").replace(/^@+/, "");
  if (!s) return null;
  const [user, host, ...rest] = s.split("@");
  if (!user || !host || rest.length || !/^[\w.-]+$/.test(user) || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host)) return null;
  return `@${user}@${host.toLowerCase()}`;
}

function parse(data: unknown): StarterPack[] {
  const list = (data as { packs?: unknown })?.packs;
  if (!Array.isArray(list)) return [];
  const packs: StarterPack[] = [];
  const slugs = new Set<string>();
  for (const p of list) {
    const slug = str(p?.slug)?.toLowerCase();
    const title = str(p?.title);
    if (!slug || !/^[a-z0-9-]+$/.test(slug) || !title || slugs.has(slug)) continue;
    const seen = new Set<string>();
    const people: PackPerson[] = [];
    for (const person of Array.isArray(p.people) ? p.people : []) {
      const handle = normalizeHandle(person?.handle);
      if (!handle || seen.has(handle.toLowerCase())) continue;
      seen.add(handle.toLowerCase());
      people.push({ handle, name: str(person.name), about: str(person.about) });
    }
    if (!people.length) continue;
    slugs.add(slug);
    packs.push({ slug, title, description: str(p.description), people });
  }
  return packs;
}

const packs = parse(raw);

/**
 * Live picks: entries in starter-packs.json with a "link" to another
 * Publik's pack instead of a people list, such as publik.social's
 * "People on Publik", which grows as people join. Fetched when shown and
 * kept for ten minutes; if their site doesn't answer, the last good copy
 * is used, or the pick is left out.
 */
type LivePick = { slug: string; title: string; description: string | null; link: string };
const livePicks: LivePick[] = (Array.isArray((raw as { packs?: unknown }).packs) ? (raw as { packs: unknown[] }).packs : [])
  .map((p) => p as Record<string, unknown>)
  .filter((p) => typeof p.link === "string" && str(p.slug) && str(p.title))
  .map((p) => ({ slug: str(p.slug)!.toLowerCase(), title: str(p.title)!, description: str(p.description), link: p.link as string }))
  .filter((p) => /^[a-z0-9-]+$/.test(p.slug) && remotePackSource(p.link));

const liveCache = new Map<string, { at: number; pack: StarterPack | null }>();
const LIVE_TTL = 10 * 60 * 1000;

async function resolveLive(pick: LivePick): Promise<StarterPack | null> {
  const hit = liveCache.get(pick.slug);
  if (hit && Date.now() - hit.at < LIVE_TTL) return hit.pack;
  const remote = await fetchRemotePack(pick.link);
  // keep the last good copy when their site is down
  const pack = remote ? { slug: pick.slug, title: pick.title, description: pick.description ?? remote.description, people: remote.people } : (hit?.pack ?? null);
  liveCache.set(pick.slug, { at: Date.now(), pack });
  return pack;
}

/** Nobody needs to be told to follow themselves. */
function withoutMe(pack: StarterPack | null): StarterPack | null {
  if (!pack) return null;
  const me = config.displayHandle.toLowerCase();
  const people = pack.people.filter((p) => p.handle.toLowerCase() !== me);
  return people.length ? { ...pack, people } : null;
}

export function parsePacks(data: unknown): StarterPack[] {
  return parse(data);
}

/** The picks: live ones first (they're about Publik itself), then the fixed lists. */
export async function listStarterPacks(): Promise<StarterPack[]> {
  const live = await Promise.all(livePicks.map(resolveLive));
  return [...live, ...packs].map(withoutMe).filter((p): p is StarterPack => p !== null);
}

export async function getStarterPack(slug: string): Promise<StarterPack | null> {
  const live = livePicks.find((p) => p.slug === slug);
  return withoutMe(live ? await resolveLive(live) : (packs.find((p) => p.slug === slug) ?? null));
}

/**
 * Who in a pack she already follows (or has asked to), by address. The
 * following table keeps the address as the remote server reports it, so
 * compare case-insensitively.
 */
export function followStates(): Map<string, string> {
  const rows = db.prepare("SELECT handle, state FROM following WHERE handle IS NOT NULL").all() as {
    handle: string;
    state: string;
  }[];
  return new Map(rows.map((r) => [r.handle.toLowerCase(), r.state]));
}

// --- her own packs ---

type PackRow = { slug: string; title: string; description: string | null; people_json: string; updated_at: string };

function fromRow(r: PackRow): StarterPack {
  let people: unknown = [];
  try {
    people = JSON.parse(r.people_json);
  } catch {}
  const [pack] = parse({ packs: [{ slug: r.slug, title: r.title, description: r.description, people }] });
  // a pack she emptied still exists, it just has nobody in it yet
  return pack ?? { slug: r.slug, title: r.title, description: r.description, people: [] };
}

export function listMyPacks(): StarterPack[] {
  return (db.prepare("SELECT * FROM starter_packs ORDER BY created_at DESC").all() as PackRow[]).map(fromRow);
}

export function getMyPack(slug: string): StarterPack | null {
  const row = db.prepare("SELECT * FROM starter_packs WHERE slug = ?").get(slug) as PackRow | undefined;
  return row ? fromRow(row) : null;
}

/** "Writers I love!" → "writers-i-love" */
export function slugify(title: string): string {
  return (
    title
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "pack"
  );
}

/** an unused slug based on the title */
export function freshSlug(title: string): string {
  const base = slugify(title);
  const taken = (s: string) => !!db.prepare("SELECT 1 FROM starter_packs WHERE slug = ?").get(s);
  let slug = base;
  for (let n = 2; taken(slug); n++) slug = `${base}-${n}`;
  return slug;
}

export function saveMyPack(slug: string, title: string, description: string | null, people: PackPerson[]) {
  db.prepare(
    `INSERT INTO starter_packs (slug, title, description, people_json) VALUES (?, ?, ?, ?)
     ON CONFLICT(slug) DO UPDATE SET title = excluded.title, description = excluded.description,
       people_json = excluded.people_json, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')`,
  ).run(slug, title, description, JSON.stringify(people));
}

export function deleteMyPack(slug: string) {
  db.prepare("DELETE FROM starter_packs WHERE slug = ?").run(slug);
}

/** the JSON another Publik reads to open her pack */
export function packJson(pack: StarterPack, owner: { handle: string; name: string }) {
  return { type: "publik-starter-pack", version: 1, owner, ...pack };
}

// --- someone else's pack, from its link ---

/**
 * "https://their.site/packs/writers" → where its JSON lives. Only that
 * shape is accepted, so pasting a link can't make her server fetch
 * arbitrary addresses.
 */
export function remotePackSource(link: string): { page: string; json: string } | null {
  let u: URL;
  try {
    u = new URL(link.trim());
  } catch {
    return null;
  }
  const m = /^\/packs\/([a-z0-9-]+)\/?$/.exec(u.pathname);
  if (u.protocol !== "https:" || !m || u.username || u.password || u.port) return null;
  return { page: `${u.origin}/packs/${m[1]}`, json: `${u.origin}/api/packs/${m[1]}` };
}

export type RemotePack = StarterPack & { owner: { handle: string | null; name: string | null }; page: string };

export async function fetchRemotePack(link: string): Promise<RemotePack | null> {
  const src = remotePackSource(link);
  if (!src || !(await mayFetch(src.json))) return null;
  try {
    const res = await fetch(src.json, {
      headers: { accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.length > 512_000) return null;
    const data = JSON.parse(text) as { owner?: { handle?: unknown; name?: unknown } };
    const [pack] = parse({ packs: [data] });
    if (!pack) return null;
    return {
      ...pack,
      owner: { handle: normalizeHandle(data.owner?.handle), name: str(data.owner?.name) },
      page: src.page,
    };
  } catch {
    return null;
  }
}
