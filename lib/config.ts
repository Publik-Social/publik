/**
 * Who this Publik belongs to and where it lives.
 *
 * The handle and display name come from first-run setup (/setup), stored in
 * the settings table. ACTOR_HANDLE still wins when it is set, so an install
 * configured by environment (loverus.se) keeps its address.
 *
 * The web address is PUBLIC_ORIGIN (or RENDER_EXTERNAL_URL on Render) when
 * set. Otherwise it's the address the site was set up on, recorded from the
 * setup request, so a host's own address (or localhost:3100 in development)
 * works without configuring anything.
 *
 * Getters, not constants: setup can change the handle while the server runs.
 */
import { getSetting } from "@/lib/settings";
import { DB_PATH } from "@/db/client";

/** settings key for the handle chosen at setup */
export const HANDLE_KEY = "actor_handle";
/** settings key for the web address recorded at setup, used when the environment sets none */
export const ORIGIN_KEY = "public_origin";

/** The address set in the environment, if any. Fedify is created with it. */
export const ENV_ORIGIN = (process.env.PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL || "").replace(/\/$/, "") || null;

const hostOf = (origin: string) => origin.replace(/^https?:\/\//, "");

export const config = {
  /** The single actor's handle, without the leading @. */
  get handle(): string {
    return process.env.ACTOR_HANDLE || getSetting(HANDLE_KEY) || "me";
  },
  /** Display name for avatars/meta; the handle until a name is set. */
  get actorName(): string {
    return getSetting("profile_name")?.trim() || this.handle;
  },
  get displayHandle(): string {
    return `@${this.handle}@${hostOf(this.origin)}`;
  },
  /** Canonical origin: the environment's, else the one recorded at setup. */
  get origin(): string {
    return ENV_ORIGIN ?? getSetting(ORIGIN_KEY)?.replace(/\/$/, "") ?? "http://localhost:3000";
  },
  /** SQLite file (Fedify KV + actor keys + app rows live here in v1). */
  dbPath: DB_PATH,
};
