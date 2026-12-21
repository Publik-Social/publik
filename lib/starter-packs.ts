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
 * skipped rather than breaking the page.
 */
import raw from "@/lib/starter-packs.json";
import { db } from "@/db/client";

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

export function parsePacks(data: unknown): StarterPack[] {
  return parse(data);
}

export function listStarterPacks(): StarterPack[] {
  return packs;
}

export function getStarterPack(slug: string): StarterPack | null {
  return packs.find((p) => p.slug === slug) ?? null;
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
  if (!src) return null;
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
