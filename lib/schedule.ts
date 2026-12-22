/**
 * Essays with a day and time. A scheduled essay is still a draft (she can
 * edit, move or cancel it); the clock publishes it. If the server was down
 * at that moment it goes out as soon as it's back.
 */
import { db } from "@/db/client";
import { getArticle, publishArticle, type ArticleError } from "@/lib/articles";
import { deliver } from "@/lib/deliver";
import { emailOn } from "@/lib/email/config";
import { addMailing } from "@/lib/email/mailings";
import type { Visibility } from "@/lib/privacy";

export type Schedule = { post_id: string; publish_at: string; visibility: Visibility; email: boolean; problem: string | null };

const YEAR_MS = 366 * 24 * 60 * 60_000;

function toSchedule(row: Record<string, unknown> | undefined): Schedule | null {
  return row ? ({ ...row, email: row.email === 1 } as Schedule) : null;
}

export function scheduleFor(postId: string): Schedule | null {
  return toSchedule(db.prepare("SELECT * FROM article_schedule WHERE post_id = ?").get(postId) as Record<string, unknown> | undefined);
}

export function listSchedules(): Map<string, Schedule> {
  const rows = db.prepare("SELECT * FROM article_schedule").all() as Record<string, unknown>[];
  return new Map(rows.map((r) => [String(r.post_id), toSchedule(r)!]));
}

/** A time from now up to a year ahead, or null. */
export function parsePublishAt(raw: string, now = Date.now()): Date | null {
  const at = new Date(raw);
  const ms = at.getTime();
  return Number.isFinite(ms) && ms > now && ms < now + YEAR_MS ? at : null;
}

export function setSchedule(postId: string, at: Date, visibility: Visibility, email: boolean): void {
  db.prepare(
    `INSERT INTO article_schedule (post_id, publish_at, visibility, email) VALUES (?, ?, ?, ?)
     ON CONFLICT(post_id) DO UPDATE SET publish_at = excluded.publish_at, visibility = excluded.visibility, email = excluded.email, problem = NULL`,
  ).run(postId, at.toISOString(), visibility, email ? 1 : 0);
}

export function clearSchedule(postId: string): void {
  db.prepare("DELETE FROM article_schedule WHERE post_id = ?").run(postId);
}

/**
 * Publish an essay and, for a public one, line up its email: together or
 * not at all, so a crash can't publish without the email or do it twice.
 */
export function publishWithEmail(
  postId: string,
  visibility: Visibility | undefined,
  /** when the email goes; null = no email */
  emailAt: Date | null,
): { ok: true; slug: string } | { ok: false; error: ArticleError } {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = publishArticle(postId, new Date(), visibility);
    if (result.ok) {
      clearSchedule(postId);
      const article = getArticle(postId);
      if (emailAt && emailOn() && article?.visibility === "public") addMailing(postId, article.title, emailAt);
    }
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/** Called by the clock. Returns how many essays went up. */
export async function publishDue(): Promise<number> {
  const due = db
    .prepare("SELECT * FROM article_schedule WHERE publish_at <= ? AND problem IS NULL ORDER BY publish_at")
    .all(new Date().toISOString()) as Record<string, unknown>[];
  let published = 0;
  for (const row of due) {
    const s = toSchedule(row)!;
    const result = publishWithEmail(s.post_id, s.visibility, s.email ? new Date() : null);
    if (!result.ok) {
      if (result.error === "not-found") clearSchedule(s.post_id);
      else db.prepare("UPDATE article_schedule SET problem = ? WHERE post_id = ?").run(result.error, s.post_id);
      continue;
    }
    published++;
    await deliver(s.post_id);
  }
  return published;
}
