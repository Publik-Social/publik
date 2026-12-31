/**
 * Members of her groups who have only an email address. They
 * ask to join on the group's page, press a button behind the link sent to
 * them, and read and write there, signed in with a cookie of the group's own.
 *
 * To the rest of groups they are members like any other: a row in
 * group_members, whose address is the group's page with "#member-…" on the
 * end instead of an account on some server. What belongs to the email is
 * here, and only the host ever sees the address.
 *
 * A link signs in once. Opening it does nothing until the button is pressed
 * (mail scanners open links), and the emails about new posts carry no such
 * link, so forwarding one lets nobody in.
 */
import { createHash, randomBytes } from "node:crypto";
import { db, newId, setUpTables, transaction } from "@/db/client";
import { memberLimit } from "@/lib/community";
import { config } from "@/lib/config";
import { cleanEmail } from "@/lib/email/address";
import { emailConnected } from "@/lib/email/config";
import { getsEmail } from "@/lib/email/domain";
import { leftThisMonth } from "@/lib/email/usage";
import { countMembers, getGroup, getMember, groupsOn, removeMember, upsertMember, type Group, type GroupMember, type MemberState } from "@/lib/groups";
import { mayVisit } from "@/lib/visitor-limit";

setUpTables(() => {
  db.exec(`
CREATE TABLE IF NOT EXISTS group_email_members (
  id            TEXT PRIMARY KEY,
  group_id      TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  -- the same person in group_members, once they've pressed the button
  actor_uri     TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL,
  confirmed     INTEGER NOT NULL DEFAULT 0,
  -- the link that signs in, as a hash: gone once it's used
  link_hash     TEXT UNIQUE,
  link_until    TEXT,
  links_sent    INTEGER NOT NULL DEFAULT 0,
  link_sent_at  TEXT,
  -- how often they hear about new posts: 'daily' · 'weekly' · 'none'
  pace          TEXT NOT NULL DEFAULT 'daily',
  -- opens the page where they change that or leave, from any email
  mail_token    TEXT NOT NULL UNIQUE,
  last_sent_at  TEXT,
  -- what was shared up to here they have seen, on the page or in an email
  seen_until    TEXT NOT NULL,
  try_after     TEXT,
  unreachable   INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL,
  UNIQUE (group_id, email)
);
CREATE TABLE IF NOT EXISTS group_email_sessions (
  token_hash  TEXT PRIMARY KEY,
  member_id   TEXT NOT NULL REFERENCES group_email_members(id) ON DELETE CASCADE,
  expires_at  TEXT NOT NULL
);
-- emails each group sent its members, by month
CREATE TABLE IF NOT EXISTS group_email_usage (
  group_id  TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  month     TEXT NOT NULL,
  sent      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (group_id, month)
);
`);
});

export type Pace = "daily" | "weekly" | "none";
export const isPace = (raw: unknown): raw is Pace => raw === "daily" || raw === "weekly" || raw === "none";

export type EmailMember = {
  id: string;
  group_id: string;
  actor_uri: string;
  name: string;
  email: string;
  confirmed: number;
  link_hash: string | null;
  link_until: string | null;
  links_sent: number;
  link_sent_at: string | null;
  pace: Pace;
  mail_token: string;
  last_sent_at: string | null;
  seen_until: string;
  try_after: string | null;
  unreachable: number;
  created_at: string;
};

export const NAME_MAX = 60;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** how long a link signs in */
const LINK_MS = DAY;
const WELCOME_MS = 14 * DAY;
/** how long an address nobody confirmed is kept */
const FORGET_MS = 3 * DAY;
export const SESSION_DAYS = 180;
/* enough to stop a bot from sending strangers email */
const LIMITS = { visitor: 12, hour: 100, day: 400 };
/** links one address gets in a day, and the shortest wait between two */
const LINKS_A_DAY = 5;
const LINK_WAIT_MS = 25_000;

const iso = (at = Date.now()) => new Date(at).toISOString();
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const newToken = () => randomBytes(24).toString("base64url");
const isToken = (raw: string) => /^[\w-]{32}$/.test(raw);

/** People can join with an email: this Publik sends email, and has some left this month. */
export const joinsByEmail = (): boolean => emailConnected() && leftThisMonth() !== 0;

export function emailMemberOf(groupId: string, actorUri: string): EmailMember | null {
  return (db.prepare("SELECT * FROM group_email_members WHERE group_id = ? AND actor_uri = ?").get(groupId, actorUri) as EmailMember | undefined) ?? null;
}

export function emailMemberByToken(groupId: string, mailToken: string): EmailMember | null {
  return (db.prepare("SELECT * FROM group_email_members WHERE group_id = ? AND mail_token = ? AND confirmed = 1").get(groupId, mailToken) as EmailMember | undefined) ?? null;
}

/** Their addresses by member, for the host's list. */
export function emailsOf(groupId: string): Map<string, EmailMember> {
  const rows = db.prepare("SELECT * FROM group_email_members WHERE group_id = ?").all(groupId) as EmailMember[];
  return new Map(rows.map((r) => [r.actor_uri, r]));
}

/* ---- asking to join, and signing in again ---- */

export type AskInput = { name: string; email: string; /** "Already a member?": only a link, for someone who is in */ signIn?: boolean };
export type Asked =
  /** a link is on its way, or would be: the page never says who is in the group */
  { ok: true } | { error: "off" | "closed" | "name" | "email" | "nomail" | "wait" | "unsent" };

/** `send` gets the token for the link. */
export async function askByEmail(group: Group, input: AskInput, ip: string, send: (member: EmailMember, token: string) => Promise<boolean>): Promise<Asked> {
  if (!joinsByEmail()) return { error: "off" };
  if (!input.signIn && !groupsOn()) return { error: "closed" };
  const name = input.name.replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
  if (!input.signIn && !name) return { error: "name" };
  const email = cleanEmail(input.email);
  if (!email) return { error: "email" };
  if (!mayVisit("groups", ip, LIMITS)) return { error: "wait" };
  // asked before looking anyone up, so the wait says nothing about who is in
  if (!(await getsEmail(email))) return { error: "nomail" };

  let member = db.prepare("SELECT * FROM group_email_members WHERE group_id = ? AND email = ?").get(group.id, email) as EmailMember | undefined;
  if (!member) {
    if (input.signIn) return { ok: true };
    const id = newId() + newId();
    db.prepare("INSERT INTO group_email_members (id, group_id, actor_uri, name, email, mail_token, seen_until, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
      id,
      group.id,
      `${config.origin}/groups/${group.id}#member-${id}`,
      name,
      email,
      newToken(),
      iso(),
      iso(),
    );
    member = byId(id)!;
  } else if (!member.confirmed && name) {
    db.prepare("UPDATE group_email_members SET name = ? WHERE id = ?").run(name, member.id);
    member = byId(member.id)!;
  }
  if (getMember(group.id, member.actor_uri)?.state === "blocked" || member.unreachable || !mayGetLink(member)) return { ok: true };

  const token = newToken();
  const recent = member.link_sent_at != null && Date.now() - Date.parse(member.link_sent_at) < DAY;
  db.prepare("UPDATE group_email_members SET link_hash = ?, link_until = ?, links_sent = ?, link_sent_at = ? WHERE id = ?").run(
    digest(token),
    iso(Date.now() + LINK_MS),
    recent ? member.links_sent + 1 : 1,
    iso(),
    member.id,
  );
  const sending = send(member, token);
  // waiting for the email would tell a visitor that this address is a member's
  if (input.signIn) {
    void sending.catch((error) => console.error("[groups] sign-in link not sent:", error));
    return { ok: true };
  }
  return (await sending) ? { ok: true } : { error: "unsent" };
}

function byId(id: string): EmailMember | null {
  return (db.prepare("SELECT * FROM group_email_members WHERE id = ?").get(id) as EmailMember | undefined) ?? null;
}

function mayGetLink(m: EmailMember): boolean {
  if (!m.link_sent_at) return true;
  const since = Date.now() - Date.parse(m.link_sent_at);
  return since > DAY || (since > LINK_WAIT_MS && m.links_sent < LINKS_A_DAY);
}

/** The link in "You're in": it may wait in the inbox a while, and often opens in another browser than the one they asked from. */
export function welcomeLink(memberId: string): string {
  const token = newToken();
  db.prepare("UPDATE group_email_members SET link_hash = ?, link_until = ? WHERE id = ?").run(digest(token), iso(Date.now() + WELCOME_MS), memberId);
  return token;
}

/** Whose link this is, while it works. */
export function memberByLink(groupId: string, token: string): EmailMember | null {
  if (!isToken(token)) return null;
  return (
    (db.prepare("SELECT * FROM group_email_members WHERE group_id = ? AND link_hash = ? AND link_until > ?").get(groupId, digest(token), iso()) as EmailMember | undefined) ?? null
  );
}

export type Entered = { session: string; state: MemberState } | { error: "gone" | "closed" };

/** They pressed the button behind the link: the address is theirs. The first time, that is the request to join. */
export function enterByLink(groupId: string, token: string): Entered {
  return transaction((): Entered => {
    const group = getGroup(groupId);
    const member = group && memberByLink(groupId, token);
    if (!group || !member) return { error: "gone" };
    let state = getMember(groupId, member.actor_uri)?.state ?? null;
    if (state === "blocked") return { error: "gone" };
    if (!state) {
      if (!groupsOn()) return { error: "closed" };
      state = group.join_mode === "open" && countMembers(groupId) < memberLimit() ? "member" : "pending";
      upsertMember({ group_id: groupId, actor_uri: member.actor_uri, inbox_uri: "", shared_inbox: null, follow_activity: null, handle: null, name: member.name, avatar: null, state });
    }
    db.prepare("UPDATE group_email_members SET confirmed = 1, link_hash = NULL, link_until = NULL, seen_until = CASE WHEN confirmed = 1 THEN seen_until ELSE ? END WHERE id = ?").run(iso(), member.id);
    return { session: startSession(member.id), state };
  });
}

/* ---- signed in ---- */

export const sessionCookie = (groupId: string) => `publik_group_${groupId}`;

function startSession(memberId: string): string {
  const token = randomBytes(32).toString("hex");
  db.prepare("DELETE FROM group_email_sessions WHERE expires_at <= ?").run(iso());
  db.prepare("INSERT INTO group_email_sessions (token_hash, member_id, expires_at) VALUES (?, ?, ?)").run(digest(token), memberId, iso(Date.now() + SESSION_DAYS * DAY));
  return token;
}

export type SignedIn = { email: EmailMember; member: GroupMember };

/** Who a group's cookie belongs to. Nobody once the host removed or blocked them. */
export function memberBySession(groupId: string, token: string | undefined): SignedIn | null {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const email = db
    .prepare("SELECT m.* FROM group_email_sessions s JOIN group_email_members m ON m.id = s.member_id WHERE s.token_hash = ? AND s.expires_at > ? AND m.group_id = ?")
    .get(digest(token), iso(), groupId) as EmailMember | undefined;
  const member = email && getMember(groupId, email.actor_uri);
  return email && member && member.state !== "blocked" ? { email, member } : null;
}

/** Writing keeps them signed in for another half year. */
export function extendSession(token: string): void {
  db.prepare("UPDATE group_email_sessions SET expires_at = ? WHERE token_hash = ?").run(iso(Date.now() + SESSION_DAYS * DAY), digest(token));
}

export function endSession(token: string): void {
  db.prepare("DELETE FROM group_email_sessions WHERE token_hash = ?").run(digest(token));
}

/** Everywhere: the host blocked them. The address stays, to recognise it. */
export function endSessions(groupId: string, actorUri: string): void {
  const m = emailMemberOf(groupId, actorUri);
  if (!m) return;
  db.prepare("DELETE FROM group_email_sessions WHERE member_id = ?").run(m.id);
  db.prepare("UPDATE group_email_members SET link_hash = NULL WHERE id = ?").run(m.id);
}

/** They left, or the host let them go: the address is deleted, and they're signed out. */
export function forgetEmailMember(groupId: string, actorUri: string): void {
  removeMember(groupId, actorUri);
  db.prepare("DELETE FROM group_email_members WHERE group_id = ? AND actor_uri = ?").run(groupId, actorUri);
}

/** Addresses nobody confirmed go after a few days (lib/clock). */
export function dropUnconfirmedMembers(): void {
  db.prepare("DELETE FROM group_email_members WHERE confirmed = 0 AND COALESCE(link_sent_at, created_at) < ?").run(iso(Date.now() - FORGET_MS));
}

/* ---- their emails ---- */

export function setPace(memberId: string, pace: Pace): void {
  db.prepare("UPDATE group_email_members SET pace = ? WHERE id = ?").run(pace, memberId);
}

/** "Unsubscribe" as mail apps show it themselves: no more emails, still a member. */
export function stopEmails(mailToken: string): boolean {
  return Number(db.prepare("UPDATE group_email_members SET pace = 'none' WHERE mail_token = ? AND confirmed = 1").run(mailToken).changes) > 0;
}

/** They're looking at the group now: no email about what's already there. */
export function markSeen(memberId: string, at = Date.now()): void {
  db.prepare("UPDATE group_email_members SET seen_until = MAX(seen_until, ?) WHERE id = ?").run(iso(at), memberId);
}

/** Lettermint says this address bounced or marked an email as spam: no more emails to it. */
export function memberUnreachable(email: string): void {
  db.prepare("UPDATE group_email_members SET unreachable = 1 WHERE email = ?").run(email.trim().toLowerCase());
}
