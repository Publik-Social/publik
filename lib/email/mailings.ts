/**
 * Emailing an essay. Publishing adds one mailing; the clock (lib/clock.ts)
 * sends it when it's due. Each essay goes to each reader at most once:
 *
 * - a mailing exists once per essay, and an edit never makes a second one;
 * - the readers and the finished email are fixed when sending starts;
 * - every reader's email has its own key, and Lettermint sends a key once
 *   within 24 hours, so trying again after a crash or timeout is safe. Past
 *   that we don't know, and stop rather than risk a second copy.
 */
import { db, newId } from "@/db/client";
import { getArticle } from "@/lib/articles";
import { emailOn, replyTo, siteOrigin } from "@/lib/email/config";
import { essayLetter, withLeaveLink } from "@/lib/email/essay";
import type { Letter } from "@/lib/email/letter";
import { sendEssays, type OutgoingEmail, type SendResult } from "@/lib/email/lettermint";
import { countReaders } from "@/lib/email/readers";
import { supportingReaders } from "@/lib/support/reading";
import { countSent, leftThisMonth } from "@/lib/email/usage";

/** publishing now leaves this long to stop the email */
export const UNDO_MS = 10 * 60_000;
/** a key is safe to repeat for 24 hours; stop a little before */
const KEY_SAFE_MS = 23 * 60 * 60_000;
const BATCH_MAX = 100;
const BATCH_BYTES = 20 * 1024 * 1024;

export type MailingState = "waiting" | "sending" | "sent" | "held" | "failed" | "cancelled";
export type Problem = "limit" | "off" | "not-public" | "lettermint";
export type Mailing = {
  id: string;
  post_id: string;
  title: string;
  state: MailingState;
  send_at: string;
  problem: Problem | null;
  finished_at: string | null;
  sent: number;
  failed: number;
  total: number;
  slug: string | null;
};

const iso = (ms: number) => new Date(ms).toISOString();

const SELECT = `
  SELECT m.id, m.post_id, m.title, m.state, m.send_at, m.problem, m.finished_at, p.slug,
    (SELECT COUNT(*) FROM email_deliveries d WHERE d.mailing_id = m.id) AS total,
    (SELECT COUNT(*) FROM email_deliveries d WHERE d.mailing_id = m.id AND d.state = 'sent') AS sent,
    (SELECT COUNT(*) FROM email_deliveries d WHERE d.mailing_id = m.id AND d.state = 'failed') AS failed
  FROM email_mailings m LEFT JOIN posts p ON p.id = m.post_id`;

export function mailingFor(postId: string): Mailing | null {
  return (db.prepare(`${SELECT} WHERE m.post_id = ?`).get(postId) as Mailing | undefined) ?? null;
}

export function listMailings(limit = 10): Mailing[] {
  return db.prepare(`${SELECT} ORDER BY m.send_at DESC LIMIT ?`).all(limit) as Mailing[];
}

/** Email this essay at `sendAt`. Does nothing if it already has a mailing. */
export function addMailing(postId: string, title: string, sendAt: Date): void {
  db.prepare("INSERT INTO email_mailings (id, post_id, title, state, send_at) VALUES (?, ?, ?, 'waiting', ?) ON CONFLICT(post_id) DO NOTHING").run(
    newId() + newId(),
    postId,
    title,
    sendAt.toISOString(),
  );
}

/** Stop an email that hasn't started. False when it's too late. */
export function cancelMailing(postId: string): boolean {
  return (
    Number(
      db.prepare("UPDATE email_mailings SET state = 'cancelled', problem = NULL WHERE post_id = ? AND state IN ('waiting', 'held')").run(postId).changes,
    ) === 1
  );
}

/** Try again after a stop. Readers who have it already are skipped. */
export function retryMailing(postId: string): boolean {
  const row = db.prepare("SELECT id, content_json FROM email_mailings WHERE post_id = ? AND state IN ('held', 'failed', 'cancelled')").get(postId) as
    | { id: string; content_json: string | null }
    | undefined;
  if (!row) return false;
  db.prepare("UPDATE email_mailings SET state = ?, problem = NULL, tries = 0, next_try_at = NULL, finished_at = NULL, send_at = ? WHERE id = ?").run(
    row.content_json ? "sending" : "waiting",
    iso(Date.now()),
    row.id,
  );
  return true;
}

/** Going to followers only gives an essay a new id (renewPostId): keep "already emailed" with it. */
export function moveMailing(from: string, to: string): void {
  db.prepare("UPDATE email_mailings SET post_id = ? WHERE post_id = ?").run(to, from);
}

function hold(id: string, problem: Problem): void {
  db.prepare("UPDATE email_mailings SET state = 'held', problem = ? WHERE id = ?").run(problem, id);
}

/** Fix the readers and the email, all at once, or hold it with the reason. */
function start(m: { id: string; post_id: string }): void {
  const article = getArticle(m.post_id);
  if (!article?.published_at || article.visibility !== "public") return hold(m.id, "not-public");
  if (!emailOn()) return hold(m.id, "off");
  const left = leftThisMonth();
  if (left != null && countReaders().confirmed > left) return hold(m.id, "limit");
  // what goes in an email can't be taken back: the whole essay only to those known to be supporters now
  const paid = article.rest_html != null;
  const letter = essayLetter(article, !paid);
  const supporting = paid ? supportingReaders() : [];
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("INSERT OR IGNORE INTO email_deliveries (mailing_id, reader_id) SELECT ?, id FROM email_readers WHERE state = 'confirmed'").run(m.id);
    const whole = db.prepare("UPDATE email_deliveries SET whole = 1 WHERE mailing_id = ? AND reader_id = ?");
    for (const id of supporting) whole.run(m.id, id);
    db.prepare("UPDATE email_mailings SET state = 'sending', title = ?, content_json = ? WHERE id = ?").run(
      article.title,
      JSON.stringify({ ...letter, replyTo: replyTo(), ...(paid && { whole: essayLetter(article, true) }) } satisfies Content),
      m.id,
    );
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

type Due = { reader_id: string; email: string; leave_token: string; tried_at: string | null; whole: number };
/** An essay for supporters goes out as two emails: its opening, and all of it. */
type Content = Letter & { replyTo: string | null; whole?: Letter };

const setDelivery = (mailingId: string, readerId: string, state: "sent" | "failed") =>
  db.prepare("UPDATE email_deliveries SET state = ? WHERE mailing_id = ? AND reader_id = ?").run(state, mailingId, readerId);

/** Send what's left of one mailing. Stops at the first problem that isn't about a single address. */
async function push(id: string, tries: number, content: Content): Promise<void> {
  // someone who left while it was going out is skipped
  db.prepare(
    "DELETE FROM email_deliveries WHERE mailing_id = ? AND state = 'queued' AND reader_id NOT IN (SELECT id FROM email_readers WHERE state = 'confirmed')",
  ).run(id);
  // tried long ago and never answered: it may have arrived, so it isn't sent again
  db.prepare("UPDATE email_deliveries SET state = 'failed' WHERE mailing_id = ? AND state = 'queued' AND tried_at < ?").run(id, iso(Date.now() - KEY_SAFE_MS));

  const largest = content.whole ?? content;
  const size = Math.max(1, Math.min(BATCH_MAX, Math.floor(BATCH_BYTES / (Buffer.byteLength(largest.html) + Buffer.byteLength(largest.text) + 2000))));
  const next = db.prepare(
    `SELECT d.reader_id, r.email, r.leave_token, d.tried_at, d.whole FROM email_deliveries d JOIN email_readers r ON r.id = d.reader_id
     WHERE d.mailing_id = ? AND d.state = 'queued' ORDER BY d.reader_id LIMIT ?`,
  );
  const compose = (r: Due): OutgoingEmail => {
    const page = `${siteOrigin()}/email/unsubscribe/${r.leave_token}`;
    const letter = r.whole === 1 && content.whole ? content.whole : content;
    return {
      to: r.email,
      subject: letter.subject,
      html: withLeaveLink(letter.html, page),
      text: withLeaveLink(letter.text, page),
      replyTo: content.replyTo,
      headers: {
        "List-Unsubscribe": `<${siteOrigin()}/api/email/unsubscribe/${r.leave_token}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
      key: `${id}:${r.reader_id}`,
    };
  };
  const attempt = async (readers: Due[]): Promise<SendResult> => {
    // the first try counts: the 24 hours start there
    const mark = db.prepare("UPDATE email_deliveries SET tried_at = COALESCE(tried_at, ?) WHERE mailing_id = ? AND reader_id = ?");
    for (const r of readers) mark.run(iso(Date.now()), id, r.reader_id);
    const result = await sendEssays(readers.map(compose));
    if (result.ok) {
      for (const r of readers) setDelivery(id, r.reader_id, "sent");
      countSent(readers.length);
    }
    return result;
  };
  const stop = (result: Exclude<SendResult, { ok: true }>) => {
    console.error("[email] essay paused:", result.detail);
    if (result.why === "limit") return hold(id, "limit");
    if (result.why === "setup") {
      db.prepare("UPDATE email_mailings SET state = 'failed', problem = 'lettermint' WHERE id = ?").run(id);
      return;
    }
    // 1, 2, 4 … minutes, at most an hour apart
    const wait = Math.min(60, 2 ** tries) * 60_000;
    db.prepare("UPDATE email_mailings SET tries = tries + 1, next_try_at = ? WHERE id = ?").run(iso(Date.now() + wait), id);
  };

  for (;;) {
    const readers = next.all(id, size) as Due[];
    if (!readers.length) break;
    const result = await attempt(readers);
    if (result.ok) continue;
    if (result.why !== "refused" && result.why !== "conflict") return stop(result);
    // one address or key spoils the whole call: send this group one by one
    for (const r of readers) {
      const one = await attempt([r]);
      if (one.ok) continue;
      if (one.why !== "refused" && one.why !== "conflict") return stop(one);
      console.error("[email] one reader skipped:", one.detail);
      setDelivery(id, r.reader_id, "failed");
    }
  }
  db.prepare("UPDATE email_mailings SET state = 'sent', content_json = NULL, finished_at = ? WHERE id = ?").run(iso(Date.now()), id);
}

/** Called by the clock: start and continue everything that's due. */
export async function sendDueMailings(): Promise<void> {
  const now = iso(Date.now());
  for (const m of db.prepare("SELECT id, post_id FROM email_mailings WHERE state = 'waiting' AND send_at <= ? ORDER BY send_at").all(now) as {
    id: string;
    post_id: string;
  }[]) {
    start(m);
  }
  for (const m of db
    .prepare("SELECT id, tries, content_json FROM email_mailings WHERE state = 'sending' AND (next_try_at IS NULL OR next_try_at <= ?) ORDER BY send_at")
    .all(now) as { id: string; tries: number; content_json: string }[]) {
    await push(m.id, m.tries, JSON.parse(m.content_json));
  }
}
