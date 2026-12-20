/**
 * Who this Publik belongs to and where it lives.
 *
 * The handle and display name come from first-run setup (/setup), stored in
 * the settings table. ACTOR_HANDLE still wins when it is set, so an install
 * configured by environment (loverus.se) keeps its address. The domain stays
 * an environment setting (PUBLIC_ORIGIN), because Fedify is created with it
 * when the server starts. On Render, RENDER_EXTERNAL_URL fills in until a
 * custom domain is set.
 *
 * Getters, not constants: setup can change the handle while the server runs.
 */
import { getSetting } from "@/lib/settings";
import { DB_PATH } from "@/db/client";

/** settings key for the handle chosen at setup */
export const HANDLE_KEY = "actor_handle";

const ORIGIN = (process.env.PUBLIC_ORIGIN ?? process.env.RENDER_EXTERNAL_URL ?? "http://localhost:3000").replace(/\/$/, "");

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
    return `@${this.handle}@${ORIGIN.replace(/^https?:\/\//, "")}`;
  },
  /** Canonical origin — Fedify mints actor/post URIs from the request, this is the fallback. */
  origin: ORIGIN,
  /** SQLite file (Fedify KV + actor keys + app rows live here in v1). */
  dbPath: DB_PATH,
};
