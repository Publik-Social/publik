/**
 * Which Publik this is, and whether a newer release exists (issue #15).
 *
 * Releases are the update channel for other people's copies: a v1.2.3 tag
 * publishes the Docker image (.github/workflows/docker.yml) and a GitHub
 * release with notes. Settings shows when a newer release exists, with a
 * link to what changed and how to update. Copies never update themselves.
 *
 * The check asks GitHub's public API at most once a day, in the background,
 * sending nothing but "Publik/<version>". PUBLIK_UPDATE_CHECK=off turns it off.
 */
import pkg from "@/package.json";
import { getSetting, setSetting } from "@/lib/settings";

export const VERSION: string = pkg.version;
export const REPO_URL = "https://github.com/publik-social/publik";
const LATEST_API = "https://api.github.com/repos/publik-social/publik/releases/latest";
const KEY = "update_check";
const DAY_MS = 24 * 60 * 60 * 1000;

type Check = { checkedAt: string; latest: string | null; url: string | null };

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

let checking = false;

async function refresh(): Promise<void> {
  if (checking) return;
  checking = true;
  try {
    const res = await fetch(LATEST_API, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": `Publik/${VERSION}` },
      signal: AbortSignal.timeout(5000),
    });
    // 404 means no release yet (or the repository isn't public): remember that too
    const body = res.ok ? ((await res.json()) as { tag_name?: string; html_url?: string }) : {};
    const check: Check = { checkedAt: new Date().toISOString(), latest: body.tag_name ?? null, url: body.html_url ?? null };
    setSetting(KEY, JSON.stringify(check));
  } catch {
    // offline or GitHub unreachable: try again on a later visit
  } finally {
    checking = false;
  }
}

export type UpdateInfo = { current: string; latest: string; notesUrl: string } | null;

/**
 * A newer release, when the last check found one. Never waits on the
 * network: a stale check starts a fresh one in the background and the
 * answer shows on a later visit.
 */
export function availableUpdate(): UpdateInfo {
  if (process.env.PUBLIK_UPDATE_CHECK === "off") return null;
  const check = readCheck();
  if (!check || Date.now() - Date.parse(check.checkedAt) > DAY_MS) void refresh();
  if (!check?.latest || compareVersions(check.latest, VERSION) <= 0) return null;
  return { current: VERSION, latest: check.latest.replace(/^v/, ""), notesUrl: check.url ?? `${REPO_URL}/releases` };
}
