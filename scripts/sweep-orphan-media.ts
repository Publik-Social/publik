/**
 * Remove abandoned uploads: media rows never attached to a post (24 h+)
 * and stray app-named files with no row. The app also does this on its own
 * after uploads (at most every 6 h); this is the manual / cron entry point.
 *
 *   node scripts/sweep-orphan-media.ts            # dry run: list what would go
 *   node scripts/sweep-orphan-media.ts --apply    # delete
 *
 * DB_PATH is honoured (default ./data/publik.db); uploads live in "uploads" next to it.
 */
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { sweepOrphanMedia } from "../lib/media-sweep.ts";

const apply = process.argv.includes("--apply");
const dbPath = process.env.DB_PATH ?? "./data/publik.db";
const db = new DatabaseSync(dbPath);
const dir = path.join(path.dirname(path.resolve(dbPath)), "uploads");

// spare the profile avatar (an unattached media row by design, like lib/media does)
const avatarRow = db.prepare("SELECT value FROM settings WHERE key = 'profile_avatar_media_id'").get() as
  | { value: string }
  | undefined;
const excludeIds = avatarRow?.value ? [avatarRow.value] : [];

const result = sweepOrphanMedia(db, dir, { dryRun: !apply, excludeIds });
const kb = (n: number) => `${Math.round(n / 1024)} KB`;

for (const r of result.rows) console.log(`- orphan row ${r.id}  ${r.files.map((f) => path.basename(f)).join(", ") || "(no file)"}  ${kb(r.bytes)}`);
for (const s of result.strays) console.log(`- stray file ${path.basename(s.file)}  ${kb(s.bytes)}`);
console.log(
  `\n${result.rows.length} orphan row(s), ${result.strays.length} stray file(s), ${kb(result.bytes)} ` +
    (apply ? "deleted." : "would be deleted (dry run; pass --apply to delete)."),
);
