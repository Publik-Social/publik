/**
 * The emails to members who joined a group with one (lib/groups-by-email):
 * the link that signs them in, "You're in", and at most once a day that
 * there's something new.
 *
 * An email from a members-only group says who wrote, never what: emails get
 * forwarded and stay in inboxes. In a group anyone can read, it has the first
 * lines too. Nothing goes out about what they have already seen on the page.
 *
 * All of it counts towards the month's emails, with essays and invitations.
 * Once two thirds are used, everyone gets one a week for the rest of it.
 */
import { trialLink } from "@/app/groups/trial";
import { db, newId } from "@/db/client";
import { emailConnected, emailEnv, replyTo, siteHost, siteOrigin } from "@/lib/email/config";
import { creditLine, creditText } from "@/lib/email/credit";
import { C, esc, noteLetter, type Letter } from "@/lib/email/letter";
import { sendOne } from "@/lib/email/lettermint";
import { countSent, leftThisMonth, monthOf, sentThisMonth } from "@/lib/email/usage";
import { MAIL_WORDS } from "@/lib/group-mail-words";
import { groupWords } from "@/lib/group-words";
import { clip } from "@/lib/group-issues";
import { getGroup, groupCover, isFromHost, isMembersOnly, listGroups, type Group, type GroupPost } from "@/lib/groups";
import { dropUnconfirmedMembers, emailMemberOf, welcomeLink, type EmailMember, type Pace } from "@/lib/groups-by-email";
import { getProfile } from "@/lib/profile";
import { withoutMentionRun } from "@/lib/text";

const MINUTE = 60_000;
const DAY = 86_400_000;
/** people often write a few things in a row: the email waits for a pause, but not for long */
const PAUSE_MS = 30 * MINUTE;
const NO_LONGER_MS = 120 * MINUTE;
const RETRY_MS = 30 * MINUTE;
const AT_ONCE = 5;
const PER_ROUND = 200;
/** openings shown in one email */
const SHOWN = 4;

const iso = (at: number) => new Date(at).toISOString();
const first = (name: string) => name.trim().split(/\s+/)[0];
const hostName = () => getProfile().name || siteHost();

export const groupUrl = (group: Pick<Group, "id">, path = "") => `${siteOrigin()}/groups/${group.id}${path}`;
const membershipUrl = (group: Group, member: EmailMember) => groupUrl(group, `/membership/${member.mail_token}`);

function picture(group: Group): string | undefined {
  const cover = groupCover(group);
  return cover?.url.startsWith("/api/media/") ? `${siteOrigin()}${cover.url}/email` : undefined;
}

async function send(group: Group, to: string, letter: Letter, key: string, headers?: Record<string, string>) {
  const result = await sendOne({ to, key, replyTo: replyTo(), headers, ...letter });
  if (result.ok) {
    countSent(1);
    db.prepare("INSERT INTO group_email_usage (group_id, month, sent) VALUES (?, ?, 1) ON CONFLICT(group_id, month) DO UPDATE SET sent = sent + 1").run(group.id, monthOf(new Date()));
  } else console.error("[groups] email not sent:", result.detail);
  return result;
}

/** The link that confirms a request to join, or signs a member in. False when it didn't go. */
export async function sendLink(group: Group, member: EmailMember, token: string): Promise<boolean> {
  const words = MAIL_WORDS[group.language];
  const w = member.confirmed ? words.signIn(group.name) : words.confirm(group.name, hostName(), group.join_mode === "approve" || isMembersOnly(group));
  const letter = noteLetter({
    subject: w.subject,
    kicker: group.name,
    title: w.title,
    paragraphs: [words.hi(first(member.name)), w.text],
    button: { label: w.button, url: groupUrl(group, `/enter/${token}`) },
    small: w.small,
  });
  return (await send(group, member.email, letter, `group-link:${newId()}${newId()}`)).ok;
}

/** The host let them in. Its button signs them in, once: only the emails about new posts never do. */
export async function sendWelcome(groupId: string, actorUri: string): Promise<void> {
  const group = getGroup(groupId);
  const member = emailMemberOf(groupId, actorUri);
  if (!group || !member || member.unreachable || !emailConnected() || leftThisMonth() === 0) return;
  const words = MAIL_WORDS[group.language];
  const w = words.welcome(group.name, hostName());
  const letter = noteLetter({
    subject: w.subject,
    title: w.title,
    picture: picture(group),
    paragraphs: [words.hi(first(member.name)), w.text],
    button: { label: w.button, url: groupUrl(group, `/enter/${welcomeLink(member.id)}`) },
    small: w.small,
    ...footer(group, member),
  });
  await send(group, member.email, letter, `group-welcome:${member.id}`);
}

/** Why they get it, how to get fewer or leave, and where the group lives. */
function footer(group: Group, member: EmailMember) {
  const words = MAIL_WORDS[group.language];
  const link = (url: string, label: string) => `<a href="${esc(url)}" style="color:${C.muted};text-decoration:underline;">${esc(label)}</a>`;
  const line = creditLine();
  const trial = line && trialLink();
  const why = words.why(group.name, hostName());
  const own = words.home(group.name, first(hostName()));
  const end = trial ? `${esc(own)} ${link(trial, words.getOwn)}.` : line ? `Sent ${line}` : "";
  return {
    foot: `${esc(why)} ${link(membershipUrl(group, member), words.change)}.${end && `<br><br>${end}`}`,
    footText: [`${why}\n${words.change}:\n${membershipUrl(group, member)}`, trial ? `${own} ${words.getOwn}: ${trial}` : creditText("line")].filter(Boolean).join("\n\n"),
  };
}

/* ---- something new ---- */

/** What others shared since they last looked. The weekly issue only repeats it. */
function newsFor(group: Group, member: EmailMember): GroupPost[] {
  return db
    .prepare(
      `SELECT * FROM group_posts p WHERE group_id = ? AND state = 'shared' AND shared_at > ? AND actor_uri <> ?
         AND NOT EXISTS (SELECT 1 FROM group_issues i WHERE i.group_id = p.group_id AND i.post_id = p.id)
       ORDER BY shared_at LIMIT 200`,
    )
    .all(group.id, member.seen_until, member.actor_uri) as GroupPost[];
}

function newsLetter(group: Group, member: EmailMember, news: GroupPost[]): Letter {
  const words = MAIL_WORDS[group.language];
  const nameOf = (p: GroupPost) => first(isFromHost(p) ? hostName() : p.actor_name || p.actor_handle?.replace(/^@/, "").split("@")[0] || groupWords(group.language).someone);
  const names = [...new Set(news.map(nameOf))];
  const mine = db.prepare("SELECT 1 FROM group_posts WHERE group_id = ? AND object_uri = ? AND actor_uri = ?");
  const toYou = news.filter((p) => p.in_reply_to && mine.get(group.id, p.in_reply_to, member.actor_uri) != null).length;
  const conversations = news.filter((p) => !p.in_reply_to).length;
  const heading = words.wrote(names);
  return noteLetter({
    subject: `${group.name}: ${heading.charAt(0).toUpperCase()}${heading.slice(1)}`,
    title: heading,
    picture: picture(group),
    paragraphs: [words.news({ conversations, toYou, answers: news.length - conversations - toYou })],
    quotes: isMembersOnly(group)
      ? []
      : news
          .map((p) => ({ by: nameOf(p), text: clip([p.title, withoutMentionRun(p.content ?? "")].filter(Boolean).join(": ").replace(/\s+/g, " ").trim(), 180) }))
          .filter((q) => q.text)
          .slice(0, SHOWN),
    button: { label: words.read, url: groupUrl(group, "?from=email") },
    ...footer(group, member),
  });
}

/** Most of the month's emails are used: the rest should last, for essays and invitations too. */
export function emailsAreShort(at = new Date()): boolean {
  const limit = emailEnv.monthlyLimit;
  return limit != null && sentThisMonth(at) >= (limit * 2) / 3;
}

export function groupEmailsThisMonth(groupId: string, at = new Date()): number {
  return (db.prepare("SELECT sent FROM group_email_usage WHERE group_id = ? AND month = ?").get(groupId, monthOf(at)) as { sent: number } | undefined)?.sent ?? 0;
}

const EVERY: Record<Exclude<Pace, "none">, number> = { daily: DAY, weekly: 7 * DAY };

/** The clock's part (lib/clock). */
export async function runGroupMail(now = Date.now()): Promise<void> {
  dropUnconfirmedMembers();
  if (!emailConnected() || leftThisMonth() === 0) return;
  const short = emailsAreShort(new Date(now));
  const due: { group: Group; member: EmailMember; news: GroupPost[] }[] = [];
  for (const group of listGroups()) {
    // only people who may be behind: this runs every minute
    const members = db
      .prepare(
        `SELECT e.* FROM group_email_members e JOIN group_members m ON m.group_id = e.group_id AND m.actor_uri = e.actor_uri AND m.state = 'member'
         WHERE e.group_id = ? AND e.pace <> 'none' AND e.unreachable = 0 AND (e.try_after IS NULL OR e.try_after <= ?)
           AND e.seen_until < (SELECT MAX(shared_at) FROM group_posts WHERE group_id = e.group_id AND state = 'shared')`,
      )
      .all(group.id, iso(now)) as EmailMember[];
    for (const member of members) {
      const every = EVERY[short || member.pace === "weekly" ? "weekly" : "daily"];
      // the first weekly one comes a week after joining
      const last = member.last_sent_at ?? (every === DAY ? null : member.created_at);
      if (last && now - Date.parse(last) < every) continue;
      const news = newsFor(group, member);
      if (news.length === 0) continue;
      const paused = now - Date.parse(news[news.length - 1].shared_at!) >= PAUSE_MS;
      if (!paused && now - Date.parse(news[0].shared_at!) < NO_LONGER_MS) continue;
      due.push({ group, member, news });
      if (due.length >= PER_ROUND) break;
    }
    if (due.length >= PER_ROUND) break;
  }
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let next = due.shift(); next; next = due.shift()) await sendNews(next.group, next.member, next.news, now);
    }),
  );
}

async function sendNews(group: Group, member: EmailMember, news: GroupPost[], now: number): Promise<void> {
  if (leftThisMonth() === 0) return;
  const upTo = news[news.length - 1].shared_at!;
  const headers = { "List-Unsubscribe": `<${siteOrigin()}/api/groups/emails/${member.mail_token}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
  const result = await send(group, member.email, newsLetter(group, member, news), `group-news:${member.id}:${upTo}`, headers);
  // "conflict": this very email went before, and the answer got lost
  if (result.ok || result.why === "conflict") {
    db.prepare("UPDATE group_email_members SET last_sent_at = ?, seen_until = MAX(seen_until, ?), try_after = NULL WHERE id = ?").run(iso(now), upTo, member.id);
  } else if (result.why === "refused") {
    db.prepare("UPDATE group_email_members SET unreachable = 1 WHERE id = ?").run(member.id);
  } else {
    db.prepare("UPDATE group_email_members SET try_after = ? WHERE id = ?").run(iso(now + RETRY_MS), member.id);
  }
}
