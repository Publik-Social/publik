/**
 * "Suggest me to other people on Publik", for someone who runs their own:
 * publik.social keeps the "People on Publik" starter pack that every Publik
 * shows, and this is how a copy it doesn't host gets in and out.
 *
 * Off until she turns it on, at setup or in Settings > Privacy. Then this
 * site says so itself, in its NodeInfo (federation/index.ts), and publik.social
 * is asked to come and look. It believes only what it reads here, so nobody
 * can put her in or take her out from somewhere else, and she leaves by
 * turning it off. All it is told is the site's address.
 */
import { config } from "@/lib/config";
import { getSetting, setSetting } from "@/lib/settings";

const KEY = "suggest_me";
/** what publik.social last heard: the address it was told about, "" when it was told she left */
const TOLD = "suggest_told";
const PEOPLE = "https://publik.social/api/people";
const AGAIN_MS = 60 * 60 * 1000;

/** Hosted copies choose this on their account page at the host. */
export const canSuggest = () => !process.env.PUBLIK_HOSTED_BY?.trim();
export const suggestMe = () => canSuggest() && getSetting(KEY) === "1";

export function setSuggestMe(on: boolean): void {
  setSetting(KEY, on ? "1" : "0");
  // have it look again, also when it was told the same before
  if (on) setSetting(TOLD, "");
}

let failedAt = 0;

/** From the clock: ask publik.social to look when something changed, again an hour later when it didn't answer. */
export async function tellSuggestions(): Promise<void> {
  const told = getSetting(TOLD) ?? "";
  const site = suggestMe() ? config.origin.replace(/\/$/, "") : "";
  if (told === site || Date.now() - failedAt < AGAIN_MS) return;
  // turned off, or moved: the address it knows is the one to look at again
  const look = site || told;
  if (!look.startsWith("https://")) return;
  try {
    const res = await fetch(PEOPLE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ site: look }),
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
    if (res.ok) return setSetting(TOLD, site);
    console.error("[suggest] publik.social answered", res.status);
  } catch (error) {
    console.error("[suggest]", error instanceof Error ? error.message : error);
  }
  failedAt = Date.now();
}
