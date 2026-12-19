export const config = {
  /** The single actor's handle, without the leading @. */
  handle: process.env.ACTOR_HANDLE ?? "anna",
  /** Display name for avatars/meta. */
  actorName: "Anna Loverus",
  displayHandle: `@${process.env.ACTOR_HANDLE ?? "anna"}@${(process.env.PUBLIC_ORIGIN ?? "http://localhost:3000")
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "")}`,
  /** Canonical origin — Fedify mints actor/post URIs from the request, this is the fallback. */
  origin: process.env.PUBLIC_ORIGIN ?? "http://localhost:3000",
  /** SQLite file (Fedify KV + actor keys + app rows live here in v1). */
  dbPath: process.env.DB_PATH ?? "./data/publik.db",
};
