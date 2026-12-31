/**
 * Friends who came along. When someone signs up at publik.social from an
 * invitation (/follow?invited) and has set up their Publik, the host says so
 * in its hourly answer (lib/community): to the one who invited, and to the
 * friend, so they can follow each other. Each is a row in Activity.
 *
 * The host gives a full username and nothing else. The name and picture come
 * from that person's own Publik. The host repeats it for some days, so a
 * Publik that doesn't answer yet is tried again an hour later.
 */
import { db } from "@/db/client";
import { parseAddress } from "@/lib/remote-follow";
import { getRemoteProfile } from "@/lib/remote-profile";

const MOST = 20;

export async function saveFriends(raw: unknown): Promise<void> {
  if (!Array.isArray(raw)) return;
  for (const f of raw.slice(0, MOST) as { handle?: unknown; invited?: unknown }[]) {
    const who = typeof f?.handle === "string" ? parseAddress(f.handle) : null;
    if (!who) continue;
    const handle = `@${who.user}@${who.host}`;
    const id = `Arrive:${handle.toLowerCase()}`;
    if (db.prepare("SELECT 1 FROM inbox_items WHERE id = ?").get(id)) continue;
    const found = await getRemoteProfile(handle);
    if (!found.ok) continue;
    const { actorUri, name, avatar } = found.profile;
    db.prepare(
      `INSERT INTO inbox_items (id, activity_type, actor_uri, actor_name, actor_avatar, actor_handle, content, occurred_at)
       VALUES (?, 'Arrive', ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ','now'))
       ON CONFLICT(id) DO NOTHING`,
    ).run(id, actorUri, name, avatar, handle, f.invited === true ? "invited" : null);
  }
}
