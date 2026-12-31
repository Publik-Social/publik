/**
 * Which Publik this is, and whether a newer release exists.
 *
 * Releases are the update channel for other people's copies: a v1.2.3 tag
 * publishes the Docker image and then a GitHub release with notes
 * (.github/workflows/docker.yml). A newer release shows in Settings and in
 * Activity, and a security fix can also come by email (lib/update-email.ts).
 * A release is a security fix when its title says "security". Copies never
 * update themselves.
 *
 * The check asks GitHub's public API at most once a day, in the background,
 * sending nothing but "Publik/<version>". PUBLIK_UPDATE_CHECK=off turns it
 * off, and copies that someone else hosts don't ask: their host updates them.
 */
import pkg from "@/package.json";
import { getSetting, setSetting } from "@/lib/settings";

export const VERSION: string = pkg.version;
export const REPO_URL = "https://github.com/publik-social/publik";
const RELEASES_API = "https://api.github.com/repos/publik-social/publik/releases?per_page=50";
const KEY = "update_check";
const LATER_KEY = "update_later";
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** how long "Later" puts off a security fix; any other release stays away until the next one */
const LATER_MS = 7 * DAY_MS;

/** `security`: the newest release that is a security fix, which may be older than `latest`. */
type Check = { checkedAt: string; latest: string | null; url: string | null; security?: string | null };
type Release = { tag_name: string; name: string | null; html_url: string; draft: boolean; prerelease: boolean };

/** -1, 0 or 1, comparing "1.2.3" style versions (a leading v is ignored). */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => v.replace(/^v/, "").split(/[.-]/).slice(0, 3).map((n) => parseInt(n, 10) || 0);
  const [pa, pb] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0) ? 1 : -1;
  return 0;
}

function readCheck(): Check | null {
  try {
    return JSON.parse(getSetting(KEY) ?? "null") as Check | null;
  } catch {
    return null;
  }
}

/** This copy looks for releases itself: not turned off, and nobody else updates it. */
const looksForUpdates = () => process.env.PUBLIK_UPDATE_CHECK !== "off" && !process.env.PUBLIK_HOSTED_BY?.trim();

let lastTry = 0;

/** Ask GitHub when the last answer is over a day old; at most once an hour while it can't be reached. */
export async function checkForUpdate(): Promise<void> {
  if (!looksForUpdates()) return;
  const last = Date.parse(readCheck()?.checkedAt ?? "");
  if (Date.now() - last < DAY_MS || Date.now() - lastTry < HOUR_MS) return;
  lastTry = Date.now();
  try {
    const res = await fetch(RELEASES_API, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": `Publik/${VERSION}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return;
    const releases = ((await res.json()) as Release[])
      .filter((r) => !r.draft && !r.prerelease && /^v?\d+\.\d+\.\d+$/.test(r.tag_name))
      .sort((a, b) => compareVersions(b.tag_name, a.tag_name));
    const check: Check = {
      checkedAt: new Date().toISOString(),
      latest: releases[0]?.tag_name ?? null,
      url: releases[0]?.html_url ?? null,
      security: releases.find((r) => /security/i.test(r.name ?? ""))?.tag_name ?? null,
    };
    setSetting(KEY, JSON.stringify(check));
  } catch {
    // offline or GitHub unreachable: the clock tries again in an hour
  }
}

/** `security`: the newest security fix this version misses, in the latest release or one before it. */
export type UpdateInfo = { current: string; latest: string; notesUrl: string; security: string | null };

/** A newer release, when the last check found one. Never waits on the network: the clock does the asking. */
export function availableUpdate(): UpdateInfo | null {
  if (!looksForUpdates()) return null;
  const check = readCheck();
  if (!check?.latest || compareVersions(check.latest, VERSION) <= 0) return null;
  return {
    current: VERSION,
    latest: check.latest.replace(/^v/, ""),
    notesUrl: check.url ?? `${REPO_URL}/releases`,
    security: check.security && compareVersions(check.security, VERSION) > 0 ? check.security.replace(/^v/, "") : null,
  };
}

/** What Later puts off: this security fix, or this release. */
const laterFor = (update: UpdateInfo) => (update.security ? `security-${update.security}` : update.latest);

/** The update Activity shows: until she updates or says Later. Settings always shows it. */
export function updateDue(): UpdateInfo | null {
  const update = availableUpdate();
  if (!update) return null;
  const [what, at] = (getSetting(LATER_KEY) ?? "").split(" ");
  if (what !== laterFor(update)) return update;
  return update.security && Date.now() - Date.parse(at) > LATER_MS ? update : null;
}

export function updateLater(): void {
  const update = availableUpdate();
  if (update) setSetting(LATER_KEY, `${laterFor(update)} ${new Date().toISOString()}`);
}
