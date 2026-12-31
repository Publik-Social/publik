/**
 * First-run setup: the owner of a fresh install picks their name, handle and
 * password in the browser (/setup) instead of in environment variables.
 *
 * Setup is open to whoever reaches it first, like WordPress or Ghost. When
 * SETUP_CODE is set (a hosted install, or a self-hoster who wants it), the
 * form also asks for that code, so a stranger who finds the new site first
 * can't claim it.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { claimPassword, passwordConfigured } from "@/lib/auth";
import { ENV_ORIGIN, HANDLE_KEY, ORIGIN_KEY } from "@/lib/config";
import { NAME_MAX } from "@/lib/profile";
import { setSetting } from "@/lib/settings";

export const PASSWORD_MIN = 10;
export const HANDLE_MAX = 30;

/** True until someone has finished setup (or the environment sets a password). */
export function needsSetup(): boolean {
  return !passwordConfigured();
}

/** Whether the handle is fixed by the environment (ACTOR_HANDLE). */
export function handleFromEnv(): string | null {
  return process.env.ACTOR_HANDLE || null;
}

export function setupCodeRequired(): boolean {
  return Boolean(process.env.SETUP_CODE);
}

/** Letters, digits and underscores, the same characters Mastodon allows. */
export function cleanHandle(raw: string): string {
  return raw.trim().replace(/^@/, "").toLowerCase();
}

export function validHandle(handle: string): boolean {
  return new RegExp(`^[a-z0-9_]{1,${HANDLE_MAX}}$`).test(handle);
}

function sameCode(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/** True when no code is required, or the given one is right. */
export function setupCodeMatches(code: string): boolean {
  const required = process.env.SETUP_CODE;
  return !required || sameCode(code.trim(), required);
}

/** Remember the address the site was set up on, unless the environment sets one. */
export function recordOrigin(origin: string): void {
  if (!ENV_ORIGIN) setSetting(ORIGIN_KEY, origin);
}

export type SetupInput = { name: string; handle: string; password: string; code: string; origin: string };
export type SetupError = "name" | "handle" | "short" | "code" | "taken";

/** Validate and store. Returns an error code, or null when the install is now set up. */
export function completeSetup(input: SetupInput): SetupError | null {
  if (!needsSetup()) return "taken";
  if (!setupCodeMatches(input.code)) return "code";
  const name = input.name.trim();
  if (!name || name.length > NAME_MAX) return "name";
  const handle = handleFromEnv() ?? cleanHandle(input.handle);
  if (!validHandle(handle)) return "handle";
  if (input.password.length < PASSWORD_MIN) return "short";
  // the password insert is the lock: only the first finished setup gets past it
  if (!claimPassword(input.password)) return "taken";
  if (!handleFromEnv()) setSetting(HANDLE_KEY, handle);
  recordOrigin(input.origin);
  setSetting("profile_name", name);
  return null;
}

/**
 * FOLLOW_ON_SETUP: addresses a new Publik follows as soon as setup is done,
 * comma separated (e.g. "@team@publik.social,@lea@example.com"), so a hosted
 * copy doesn't open to an empty feed. Unset on self-hosted installs. Runs once,
 * right after the first setup, and each follow is an ordinary follow the
 * person can undo.
 */
export async function followOnSetup(): Promise<void> {
  const list = (process.env.FOLLOW_ON_SETUP ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!list.length) return;
  const { followHandle } = await import("@/lib/follow");
  const { rememberGivenFollows } = await import("@/lib/first-steps");
  rememberGivenFollows(list);
  for (const address of list) {
    try {
      const r = await followHandle(address);
      if (!r.ok) console.error(`[setup] couldn't follow ${address}: ${r.error}${r.detail ? ` (${r.detail})` : ""}`);
    } catch (e) {
      console.error(`[setup] couldn't follow ${address}:`, e);
    }
  }
}
