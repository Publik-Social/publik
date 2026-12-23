/**
 * The weekly issue (groups phase 2, the Reading room's signature): every
 * Monday the group sends its members "Book club, No. 12, week of 14
 * December": a cover line, up to three conversations from the week and one
 * quote. It goes out as a post from the group, so it reaches members in
 * whatever app they use, and it sits in the group as a card. Public groups
 * also get a page for each issue that anyone can read and join from.
 *
 * Quiet weeks get no issue. The host can switch issues off in Manage.
 */
import { db, setUpTables } from "@/db/client";
import { config } from "@/lib/config";
import { getGroup, type Group, type GroupPost } from "@/lib/groups";

setUpTables(() => {
  db.exec(`
CREATE TABLE IF NOT EXISTS group_issues (
  group_id    TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  number      INTEGER NOT NULL,
  week_of     TEXT NOT NULL,
  post_id     TEXT,
  picks_json  TEXT NOT NULL,
  quote_json  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (group_id, number),
  UNIQUE (group_id, week_of)
);
`);
  const cols = db.prepare("PRAGMA table_info(groups)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "weekly_issue")) db.exec("ALTER TABLE groups ADD COLUMN weekly_issue INTEGER NOT NULL DEFAULT 1");
});

export type IssuePick = {
  /** the conversation's group post id (its anchor on the group page) */
  id: string;
  url: string | null;
  title: string | null;
  /** the first words of the post, plain text */
  lead: string;
  by: string;
  /** who answered this week, by first name, without counting */
  repliers: string[];
  fresh: boolean;
};

export type IssueQuote = { text: string; by: string; id: string };

export type Issue = {
  group_id: string;
  number: number;
  /** the Monday the week began, YYYY-MM-DD */
  week_of: string;
  post_id: string | null;
  picks: IssuePick[];
  quote: IssueQuote | null;
  created_at: string;
};

/** Issues go out on Mondays from 07:00 UTC (08:00 in Stockholm). */
const SEND_HOUR_UTC = 7;
const DAY = 86_400_000;

function toIssue(row: Record<string, unknown> | undefined): Issue | null {
  if (!row) return null;
  return {
    group_id: String(row.group_id),
    number: Number(row.number),
    week_of: String(row.week_of),
    post_id: row.post_id ? String(row.post_id) : null,
    picks: JSON.parse(String(row.picks_json)) as IssuePick[],
    quote: row.quote_json ? (JSON.parse(String(row.quote_json)) as IssueQuote) : null,
    created_at: String(row.created_at),
  };
}

export function weeklyIssueOn(group: Pick<Group, "id">): boolean {
  const row = db.prepare("SELECT weekly_issue FROM groups WHERE id = ?").get(group.id) as { weekly_issue: number } | undefined;
  return row?.weekly_issue !== 0;
}

export function setWeeklyIssue(groupId: string, on: boolean): void {
  db.prepare("UPDATE groups SET weekly_issue = ? WHERE id = ?").run(on ? 1 : 0, groupId);
}

export function getIssue(groupId: string, number: number): Issue | null {
  return toIssue(db.prepare("SELECT * FROM group_issues WHERE group_id = ? AND number = ?").get(groupId, number) as Record<string, unknown> | undefined);
}

export function listIssues(groupId: string, limit = 20): Issue[] {
  return (db.prepare("SELECT * FROM group_issues WHERE group_id = ? ORDER BY number DESC LIMIT ?").all(groupId, limit) as Record<string, unknown>[]).map(
    (r) => toIssue(r)!,
  );
}

/** Group post id → its issue, for showing issue posts as cards. */
export function issuesByPost(groupId: string): Map<string, Issue> {
  return new Map(
    listIssues(groupId, 200)
      .filter((i) => i.post_id)
      .map((i) => [i.post_id!, i]),
  );
}

export function issueUrl(issue: Pick<Issue, "group_id" | "number">): string {
  return `${config.origin}/groups/${issue.group_id}/issues/${issue.number}`;
}

/** "14 December" */
export function weekLabel(weekOf: string): string {
  return new Date(`${weekOf}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
}

/** The Monday (UTC) of the week holding `at`, as YYYY-MM-DD. */
export function mondayOf(at: number): string {
  const d = new Date(at);
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back)).toISOString().slice(0, 10);
}

/**
 * The week an issue is due for now, or null: on a Monday after 07:00 UTC
 * (or later that week, if the server was down), the week that just ended.
 */
export function dueWeek(groupId: string, now = Date.now()): string | null {
  const thisMonday = mondayOf(now);
  if (now < Date.parse(`${thisMonday}T00:00:00Z`) + SEND_HOUR_UTC * 3_600_000) return null;
  const weekOf = new Date(Date.parse(`${thisMonday}T00:00:00Z`) - 7 * DAY).toISOString().slice(0, 10);
  const done = db.prepare("SELECT 1 FROM group_issues WHERE group_id = ? AND week_of = ?").get(groupId, weekOf);
  return done ? null : weekOf;
}

const plainText = (html: string | null): string =>
  (html ?? "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/p>\s*<p[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/** Cut at a word, with an ellipsis, so a lead or quote reads as a sentence. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,;:.–-]+$/, "")}…`;
}

const firstName = (p: Pick<GroupPost, "actor_name" | "actor_handle">): string =>
  (p.actor_name || p.actor_handle?.replace(/^@/, "").split("@")[0] || "Someone").split(" ")[0];

/**
 * What last week held: conversations that started or were answered in it,
 * the busiest first (new ones win ties), at most three; and one quote, the
 * fullest reply of the week. Issues themselves never count.
 */
export function pickWeek(groupId: string, weekOf: string): { picks: IssuePick[]; quote: IssueQuote | null } {
  const from = `${weekOf}T00:00:00.000Z`;
  const to = new Date(Date.parse(from) + 7 * DAY).toISOString();
  const issuePosts = new Set(listIssues(groupId, 500).map((i) => i.post_id));
  const roots = (
    db
      .prepare(
        `SELECT * FROM group_posts WHERE group_id = ? AND state = 'shared' AND in_reply_to IS NULL AND last_activity >= ? AND published_at < ?`,
      )
      .all(groupId, from, to) as GroupPost[]
  ).filter((p) => !issuePosts.has(p.id));

  const scored = roots.map((root) => {
    const replies = threadReplies(groupId, root.object_uri).filter((r) => r.published_at >= from && r.published_at < to);
    const fresh = root.published_at >= from;
    return { root, replies, fresh, score: replies.length + (fresh ? 1.5 : 0) };
  });
  const top = scored.filter((s) => s.fresh || s.replies.length > 0).sort((a, b) => b.score - a.score || b.root.last_activity.localeCompare(a.root.last_activity)).slice(0, 3);

  const picks: IssuePick[] = top.map(({ root, replies, fresh }) => ({
    id: root.id,
    url: root.url,
    title: root.title,
    lead: clip(plainText(root.content), 160),
    by: firstName(root),
    repliers: [...new Set(replies.map(firstName))].filter((n) => n !== firstName(root) || replies.length > 1).slice(0, 4),
    fresh,
  }));

  let quote: IssueQuote | null = null;
  for (const { replies } of top) {
    for (const r of replies) {
      const text = plainText(r.content);
      if (text.length >= 40 && (!quote || text.length > quote.text.length)) quote = { text, by: firstName(r), id: r.id };
    }
  }
  if (quote) quote.text = clip(quote.text, 220);
  return { picks, quote };
}

function threadReplies(groupId: string, rootUri: string): GroupPost[] {
  const out: GroupPost[] = [];
  let frontier = [rootUri];
  for (let depth = 0; frontier.length > 0 && depth < 10; depth++) {
    const marks = frontier.map(() => "?").join(",");
    const rows = db
      .prepare(`SELECT * FROM group_posts WHERE group_id = ? AND state = 'shared' AND in_reply_to IN (${marks})`)
      .all(groupId, ...frontier) as GroupPost[];
    out.push(...rows);
    frontier = rows.map((r) => r.object_uri);
  }
  return out;
}

/** "3 new conversations in Book club this week." */
export function coverLine(group: Pick<Group, "name">, picks: IssuePick[]): string {
  const fresh = picks.filter((p) => p.fresh).length;
  if (fresh === 0) return `The week in ${group.name}: the conversations that kept going.`;
  return `${fresh === 1 ? "One new conversation" : `${fresh} new conversations`} in ${group.name} this week.`;
}

export function issueTitle(group: Pick<Group, "name">, issue: Pick<Issue, "number" | "week_of">): string {
  return `${group.name}, No. ${issue.number}, week of ${weekLabel(issue.week_of)}`;
}

const names = (list: string[]): string =>
  list.length <= 1 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;

export function pickByline(p: IssuePick): string {
  if (p.repliers.length === 0) return `${p.fresh ? "Started" : "From"} by ${p.by}`;
  return `${p.by}${p.fresh ? " started it" : "’s thread"}; ${names(p.repliers)} replied`;
}

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * The issue as the group's post: whole in itself, because members of a
 * members-only group can't open the page. Public groups add a link to it.
 */
export function issueHtml(group: Group, issue: Issue): string {
  const link = (p: IssuePick) => p.url ?? `${config.origin}/groups/${group.id}#${p.id}`;
  const parts = [
    `<p><strong>${esc(issueTitle(group, issue))}</strong></p>`,
    `<p>${esc(coverLine(group, issue.picks))}</p>`,
    ...issue.picks.map(
      (p, i) =>
        `<p>${i + 1}. <a href="${esc(link(p))}">${esc(p.title || p.lead || "A conversation")}</a>${p.title && p.lead ? `<br/>${esc(p.lead)}` : ""}<br/>${esc(pickByline(p))}</p>`,
    ),
    issue.quote ? `<blockquote><p>“${esc(issue.quote.text)}” ${esc(issue.quote.by)}</p></blockquote>` : "",
    group.visibility === "members" ? "" : `<p><a href="${esc(issueUrl(issue))}">Read the issue</a></p>`,
  ];
  return parts.join("");
}

/** The same as plain text, kept on the group post so the group page and search have words. */
export function issueText(group: Group, issue: Issue): string {
  return [
    issueTitle(group, issue),
    coverLine(group, issue.picks),
    ...issue.picks.map((p, i) => `${i + 1}. ${p.title || p.lead}\n${pickByline(p)}`),
    issue.quote ? `“${issue.quote.text}” ${issue.quote.by}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Make the issue for a week, or null for a quiet one. Numbers count up from 1. */
export function makeIssue(groupId: string, weekOf: string): Issue | null {
  const group = getGroup(groupId);
  if (!group) return null;
  const { picks, quote } = pickWeek(groupId, weekOf);
  if (picks.length === 0) return null;
  const last = db.prepare("SELECT MAX(number) AS n FROM group_issues WHERE group_id = ?").get(groupId) as { n: number | null };
  const number = (last.n ?? 0) + 1;
  db.prepare("INSERT INTO group_issues (group_id, number, week_of, picks_json, quote_json) VALUES (?, ?, ?, ?, ?)").run(
    groupId,
    number,
    weekOf,
    JSON.stringify(picks),
    quote ? JSON.stringify(quote) : null,
  );
  return getIssue(groupId, number);
}

/** Quiet weeks are marked as done (number 0 rows aren't kept), so they're not looked at again every minute. */
const quiet = new Map<string, string>();
export function markQuiet(groupId: string, weekOf: string): void {
  quiet.set(groupId, weekOf);
}
export function isQuiet(groupId: string, weekOf: string): boolean {
  return quiet.get(groupId) === weekOf;
}

export function setIssuePost(groupId: string, number: number, postId: string): void {
  db.prepare("UPDATE group_issues SET post_id = ? WHERE group_id = ? AND number = ?").run(postId, groupId, number);
}

export function issueForPost(postId: string): Issue | null {
  return toIssue(db.prepare("SELECT * FROM group_issues WHERE post_id = ?").get(postId) as Record<string, unknown> | undefined);
}
