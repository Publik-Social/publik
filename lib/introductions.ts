/**
 * A reader introduces the writer: a few words of their own, one essay to
 * read first, and who they are. It's theirs to send to friends (/r/ID), and
 * it stands beside the sign-up. Nothing shows before the reader has
 * confirmed their address and the writer has said yes. Off until she turns it on.
 */
import { createHash, randomBytes } from "node:crypto";
import sharp from "sharp";
import { db, newId, setUpTables } from "@/db/client";
import { introducedMail, introduceMail } from "@/lib/comment-mail";
import { block, known, line, nameOf, personFor, remember } from "@/lib/comments";
import { cleanEmail } from "@/lib/email/address";
import { emailConnected, siteOrigin } from "@/lib/email/config";
import { getsEmail } from "@/lib/email/domain";
import { INTRO_MAX, type IntroAnswer, type IntroInput, type Introduction } from "@/lib/introduction-shape";
import { safeUrl } from "@/lib/people-href";
import { forgetPost } from "@/lib/picks";
import { getSetting, setSetting } from "@/lib/settings";
import { mayVisit } from "@/lib/visitor-limit";

setUpTables(() => {
  db.exec(`
  CREATE TABLE IF NOT EXISTS introductions (
    id         TEXT PRIMARY KEY,
    person_id  TEXT NOT NULL REFERENCES comment_people(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    -- who they are, in a line, and a page of theirs
    about      TEXT NOT NULL DEFAULT '',
    url        TEXT,
    words      TEXT NOT NULL,
    post_id    TEXT REFERENCES posts(id) ON DELETE SET NULL,
    -- she may introduce them back in a newsletter
    may_meet   INTEGER NOT NULL DEFAULT 0,
    state      TEXT NOT NULL CHECK (state IN ('unconfirmed', 'waiting', 'shown')),
    token_hash TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  )
`);
  // their picture, small, if they gave one: it goes when the introduction does
  if (!(db.prepare("PRAGMA table_info(introductions)").all() as { name: string }[]).some((c) => c.name === "picture")) db.exec("ALTER TABLE introductions ADD COLUMN picture BLOB");
});

const ON = "introductions";
export const introductionsOn = (): boolean => getSetting(ON) === "1" && emailConnected();
export const setIntroductions = (on: boolean): void => setSetting(ON, on ? "1" : "");

const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const LIMITS = { visitor: 5, hour: 30, day: 100 };
export const introductionUri = (id: string): string => `${siteOrigin()}/r/${id}`;

type Row = Omit<Introduction, "essay" | "may_meet" | "face"> & { may_meet: number; face: number; essay_title: string | null; essay_slug: string | null; essay_subtitle: string | null; essay_cover: string | null };
const SELECT = `SELECT i.id, i.name, i.about, i.url, i.words, i.state, i.may_meet, i.picture IS NOT NULL AS face, i.created_at AS at, c.email,
    p.title AS essay_title, p.slug AS essay_slug, p.subtitle AS essay_subtitle, p.cover_media_id AS essay_cover
  FROM introductions i JOIN comment_people c ON c.id = i.person_id
  LEFT JOIN posts p ON p.id = i.post_id AND p.published_at IS NOT NULL AND p.visibility = 'public' AND p.archived_at IS NULL`;
const toView = ({ essay_title, essay_slug, essay_subtitle, essay_cover, may_meet, face, ...r }: Row): Introduction => ({
  ...r,
  may_meet: may_meet === 1,
  face: face === 1,
  essay: essay_slug ? { title: essay_title || "Untitled", slug: essay_slug, subtitle: essay_subtitle, cover: essay_cover } : null,
});

export async function introduce(input: IntroInput, ip: string): Promise<IntroAnswer> {
  if (!introductionsOn()) return "closed";
  const words = block(input.words, INTRO_MAX.words);
  if (!words) return "words";
  const typed = line(input.url, INTRO_MAX.url);
  const url = typed ? safeUrl(/^https?:/i.test(typed) ? typed : `https://${typed}`) : null;
  if (typed && (!url || !new URL(url).hostname.includes("."))) return "link";
  const post = db.prepare("SELECT id FROM posts WHERE id = ? AND kind = 'article' AND published_at IS NOT NULL AND visibility = 'public'").get(String(input.essay ?? "")) as { id: string } | undefined;
  const here = await known();
  const name = here?.name ?? nameOf(input.name);
  if (!name) return "name";
  if (!mayVisit("introduce", ip, LIMITS)) return "wait";
  const picture = input.picture ? await smallPicture(input.picture) : null;
  if (input.picture && !picture) return "picture";
  const said = { picture, name, about: line(input.about, INTRO_MAX.about), url, words, post: post?.id ?? null, meet: input.mayMeet === true };
  if (here) {
    insert(here.id, said, "waiting", null);
    return "waiting";
  }
  const email = cleanEmail(input.email ?? "");
  if (!email) return "address";
  if (!(await getsEmail(email))) return "nomail";
  const person = personFor(email, name);
  const waiting = db.prepare("SELECT COUNT(*) AS n FROM introductions WHERE person_id = ? AND state = 'unconfirmed'").get(person.id) as { n: number };
  if (waiting.n >= 2) return "wait";
  const secret = randomBytes(24).toString("base64url");
  const id = insert(person.id, said, "unconfirmed", digest(secret));
  if (await introduceMail(email, secret, words)) return "check";
  db.prepare("DELETE FROM introductions WHERE id = ?").run(id);
  return "failed";
}

/** As large as it's ever shown, and nothing but the picture: where and when it was taken stays behind. */
async function smallPicture(typed: unknown): Promise<Uint8Array | null> {
  const data = typeof typed === "string" && typed.length < 900_000 ? /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(typed)?.[1] : null;
  if (!data) return null;
  return sharp(Buffer.from(data, "base64"), { limitInputPixels: 4_000_000 }).autoOrient().resize({ width: 360, height: 418, fit: "cover", position: "top" }).jpeg({ quality: 82, mozjpeg: true }).toBuffer().catch(() => null);
}

/** Their picture. Before she has said yes, only she sees it. */
export function introductionFace(id: string, writer: boolean): Uint8Array | null {
  const row = db.prepare("SELECT picture, state FROM introductions WHERE id = ?").get(id) as { picture: Uint8Array | null; state: string } | undefined;
  return row?.picture && (writer || (row.state === "shown" && introductionsOn())) ? row.picture : null;
}

function insert(person: string, said: { picture: Uint8Array | null; name: string; about: string; url: string | null; words: string; post: string | null; meet: boolean }, state: string, token: string | null): string {
  const id = newId() + newId();
  db.prepare("INSERT INTO introductions (id, person_id, name, about, url, words, post_id, may_meet, picture, state, token_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
    id, person, said.name, said.about, said.url, said.words, said.post, said.meet ? 1 : 0, said.picture, state, token,
  );
  return id;
}

/** The button behind the link in the email. */
export async function confirmIntroduction(secret: string): Promise<boolean> {
  const row = db.prepare("SELECT id, person_id, name, state FROM introductions WHERE token_hash = ?").get(digest(secret)) as { id: string; person_id: string; name: string; state: string } | undefined;
  if (!row) return false;
  if (row.state === "unconfirmed") {
    db.prepare("UPDATE introductions SET state = 'waiting' WHERE id = ?").run(row.id);
    db.prepare("UPDATE comment_people SET confirmed_at = COALESCE(confirmed_at, ?), name = ? WHERE id = ?").run(new Date().toISOString(), row.name, row.person_id);
    await remember(row.person_id);
  }
  return true;
}

/** Hers: all of them, those waiting first. */
export const allIntroductions = (): Introduction[] =>
  (db.prepare(`${SELECT} WHERE i.state <> 'unconfirmed' ORDER BY i.state = 'waiting' DESC, i.created_at DESC`).all() as Row[]).map(toView);

export const countWaitingIntroductions = (): number => (db.prepare("SELECT COUNT(*) AS n FROM introductions WHERE state = 'waiting'").get() as { n: number }).n;

/** Beside the sign-up. An address is nobody's business there. */
export const shownIntroductions = (max: number): Introduction[] =>
  introductionsOn() ? (db.prepare(`${SELECT} WHERE i.state = 'shown' ORDER BY i.created_at DESC LIMIT ?`).all(max) as Row[]).map((r) => ({ ...toView(r), email: "" })) : [];

export function introduction(id: string): Introduction | null {
  const row = db.prepare(`${SELECT} WHERE i.id = ?`).get(id) as Row | undefined;
  return row ? toView(row) : null;
}

/** Yes: it shows, and the reader gets the link to send on. */
export async function showIntroduction(id: string): Promise<void> {
  const it = introduction(id);
  if (it?.state !== "waiting") return;
  db.prepare("UPDATE introductions SET state = 'shown' WHERE id = ?").run(id);
  await introducedMail(it.email, id);
}

export function deleteIntroduction(id: string): void {
  db.prepare("DELETE FROM introductions WHERE id = ?").run(id);
  forgetPost(introductionUri(id));
}

export const dropUnconfirmedIntroductions = (): void => void db.prepare("DELETE FROM introductions WHERE state = 'unconfirmed' AND datetime(created_at) < datetime('now', '-7 days')").run();
