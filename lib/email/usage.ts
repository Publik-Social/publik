/** Emails sent each calendar month (UTC), counted as Lettermint accepts them. */
import { db } from "@/db/client";
import { emailEnv } from "@/lib/email/config";

export const monthOf = (at: Date) => at.toISOString().slice(0, 7);

export function countSent(n: number, at = new Date()): void {
  if (n <= 0) return;
  db.prepare("INSERT INTO email_usage (month, sent) VALUES (?, ?) ON CONFLICT(month) DO UPDATE SET sent = sent + excluded.sent").run(monthOf(at), n);
}

export function sentThisMonth(at = new Date()): number {
  const row = db.prepare("SELECT sent FROM email_usage WHERE month = ?").get(monthOf(at)) as { sent: number } | undefined;
  return row?.sent ?? 0;
}

/** Emails left this month; null = no limit. */
export function leftThisMonth(at = new Date()): number | null {
  const limit = emailEnv.monthlyLimit;
  return limit == null ? null : Math.max(0, limit - sentThisMonth(at));
}

/** Earlier months, newest first. */
export function earlierMonths(limit = 5, at = new Date()): { month: string; sent: number }[] {
  return db.prepare("SELECT month, sent FROM email_usage WHERE month < ? ORDER BY month DESC LIMIT ?").all(monthOf(at), limit) as {
    month: string;
    sent: number;
  }[];
}
