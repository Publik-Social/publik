import { appBody, appError, appGate, NO_STORE } from "@/lib/app-request";
import { config } from "@/lib/config";
import { followPack } from "@/lib/follow-pack";
import { fetchRemotePack, followStates, getMyPack, getStarterPack, listMyPacks, listStarterPacks, type StarterPack } from "@/lib/starter-packs";

export const runtime = "nodejs";

/** pick: ships with Publik; mine: she made it; link: another Publik's, by its address */
type Source = "pick" | "mine" | "link";

/** One pack, with whom she follows already. `key` is its slug, or its link. */
function appPack(source: Source, key: string, pack: StarterPack, by: string | null, url: string | null) {
  const states = followStates();
  return {
    source,
    key,
    title: pack.title,
    description: pack.description,
    by,
    /** a page to share, when it has one */
    url,
    people: pack.people.map((p) => ({
      handle: p.handle,
      name: p.name?.replace(/:[\w-]+:/g, "").replace(/\s+/g, " ").trim() || p.handle.split("@")[1],
      about: p.about,
      follow: states.get(p.handle.toLowerCase()) ?? "none",
    })),
  };
}

const mine = (p: StarterPack) => appPack("mine", p.slug, p, null, `${config.origin}/packs/${p.slug}`);

async function find(source: unknown, key: unknown) {
  if (typeof key !== "string" || key.length > 2000) return null;
  if (source === "pick") {
    const pack = await getStarterPack(key);
    return pack && { pack, shown: () => appPack("pick", key, pack, null, null) };
  }
  if (source === "mine") {
    const pack = getMyPack(key);
    return pack && { pack, shown: () => mine(pack) };
  }
  if (source === "link") {
    const pack = await fetchRemotePack(key);
    return pack && { pack, shown: () => appPack("link", key, pack, pack.owner.name ?? pack.owner.handle, pack.page) };
  }
  return null;
}

const GONE = "Couldn\u2019t open that pack. Check the link, or try again in a moment.";

/** GET /api/app/packs — the picks and her own; with ?source=&key=, one pack. */
export async function GET(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  const q = new URL(request.url).searchParams;
  if (q.has("source")) {
    const found = await find(q.get("source"), q.get("key"));
    return found ? Response.json({ packs: [found.shown()] }, NO_STORE) : appError(GONE, 404);
  }
  const picks = (await listStarterPacks()).map((p) => appPack("pick", p.slug, p, null, null));
  return Response.json({ packs: [...picks, ...listMyPacks().map(mine)] }, NO_STORE);
}

/** POST /api/app/packs — {source, key}: follow everyone in it she doesn't follow yet. */
export async function POST(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  const body = await appBody(request);
  const found = await find(body.source, body.key);
  if (!found) return appError(GONE, 404);
  const { followed, failed } = await followPack(found.pack);
  return Response.json({ followed, failed, pack: found.shown() });
}
