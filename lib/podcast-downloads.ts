/**
 * One number per episode: downloads. The same app asking again within a
 * day is one download, as podcast hosts count them. To tell, a scrambled
 * form of address and app stays in memory until midnight; it can't be
 * turned back, is never stored, and nothing about the listener is kept.
 */
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/db/client";
import { parseRange } from "@/lib/serve-file";

let day = "";
let salt = randomBytes(16);
let seen = new Set<string>();
const MOST = 200_000;

const ROBOT = /bot\b|crawler|spider|facebookexternalhit|preview|^curl|^wget/i;

export function countDownload(postId: string, request: Request): void {
  // the start of the file: jumping around in it is the same listen
  const range = parseRange(request.headers.get("range"), Number.MAX_SAFE_INTEGER);
  if (range === "bad" || (range && (range.start > 0 || range.end <= 1))) return;
  const app = request.headers.get("user-agent") ?? "";
  if (ROBOT.test(app)) return;
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day || seen.size > MOST) {
    day = today;
    salt = randomBytes(16);
    seen = new Set();
  }
  // the last address is the one our own proxy saw; the ones before it can be made up
  const address = request.headers.get("x-forwarded-for")?.split(",").pop()?.trim() ?? "";
  const who = createHash("sha256").update(salt).update(`${postId}|${address}|${app}`).digest("base64").slice(0, 16);
  if (seen.has(who)) return;
  seen.add(who);
  db.prepare("UPDATE episodes SET downloads = downloads + 1 WHERE post_id = ?").run(postId);
}
