/**
 * One-off repair: rebuild inbox_items.content from the stored object_json.
 *
 * Before this fix, recordInbox stripped tags with a bare regex — entities
 * like `&#39;` survived into the text and <p>/<br> line breaks were lost.
 * Every row keeps the original ActivityPub object in object_json, so the
 * text can be re-derived with the fixed stripHtml instead of patched.
 *
 *   node scripts/repair-inbox-content.ts            # dry run: show what changes
 *   node scripts/repair-inbox-content.ts --apply    # write the changes
 *
 * DB_PATH is honoured (default ./data/publik.db).
 */
import { DatabaseSync } from "node:sqlite";
import { stripHtml } from "../lib/text.ts";

const apply = process.argv.includes("--apply");
const db = new DatabaseSync(process.env.DB_PATH ?? "./data/publik.db");

type Row = { id: string; content: string | null; object_json: string | null };
const rows = db.prepare("SELECT id, content, object_json FROM inbox_items WHERE object_json IS NOT NULL").all() as Row[];

const update = db.prepare("UPDATE inbox_items SET content = ? WHERE id = ?");
let changed = 0;

for (const row of rows) {
  let html: unknown;
  try {
    html = JSON.parse(row.object_json!).content;
  } catch {
    continue;
  }
  if (typeof html !== "string") continue;
  const next = stripHtml(html);
  if (next === (row.content ?? "")) continue;
  changed++;
  console.log(`- ${row.id}\n    before: ${JSON.stringify((row.content ?? "").slice(0, 90))}\n    after:  ${JSON.stringify(next.slice(0, 90))}`);
  if (apply) update.run(next, row.id);
}

console.log(`\n${rows.length} rows checked, ${changed} ${apply ? "updated" : "would change (dry run; pass --apply to write)"}.`);
