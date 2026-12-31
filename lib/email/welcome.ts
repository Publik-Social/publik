/**
 * The welcome email: one, to each person who signs up while it's on. The
 * clock sends it within a minute of their confirming. Lettermint sends a key
 * once within 24 hours, so trying again is safe until then; after that it's
 * too late for a welcome anyway, and it's dropped.
 */
import { db } from "@/db/client";
import { getArticle, type ArticleRow } from "@/lib/articles";
import { emailOn, replyTo, siteOrigin } from "@/lib/email/config";
import type { EmailDesign } from "@/lib/email/design";
import { welcomeLetter, withLeaveLink } from "@/lib/email/essay";
import type { Letter } from "@/lib/email/letter";
import { sendEssays } from "@/lib/email/lettermint";
import { countSent, leftThisMonth } from "@/lib/email/usage";
import type { Welcome } from "@/lib/email/welcome-shape";
import { savedWelcome } from "@/lib/email/welcome-text";

const TOO_LATE_MS = 23 * 60 * 60_000;
/** in one round, so a rush of sign-ups doesn't hold up everything else */
const AT_ONCE = 50;

/** An essay she took down, or keeps to followers, is left out. */
const open = (a: ArticleRow | null): a is ArticleRow => a != null && a.published_at != null && a.visibility === "public" && a.slug != null;

export function composeWelcome({ essays, ...said }: Welcome, design?: EmailDesign, html?: string): Letter {
  return welcomeLetter({ ...said, essays: essays.map((id) => getArticle(id)).filter(open) }, design, html);
}

export async function sendWelcomes(): Promise<void> {
  db.prepare("UPDATE email_readers SET welcome_due = NULL WHERE welcome_due < ?").run(new Date(Date.now() - TOO_LATE_MS).toISOString());
  const due = db.prepare("SELECT id, email, leave_token FROM email_readers WHERE welcome_due IS NOT NULL AND state = 'confirmed' ORDER BY welcome_due LIMIT ?").all(AT_ONCE) as {
    id: string;
    email: string;
    leave_token: string;
  }[];
  if (!due.length || !emailOn()) return;
  const done = db.prepare("UPDATE email_readers SET welcome_due = NULL WHERE id = ?");
  const welcome = savedWelcome();
  // turned off after they signed up
  if (!welcome.on) return due.forEach((r) => done.run(r.id));
  const letter = composeWelcome(welcome);
  for (const r of due) {
    if ((leftThisMonth() ?? 1) <= 0) return;
    const page = `${siteOrigin()}/email/unsubscribe/${r.leave_token}`;
    const result = await sendEssays([
      {
        to: r.email,
        subject: letter.subject,
        html: withLeaveLink(letter.html, page),
        text: withLeaveLink(letter.text, page),
        replyTo: replyTo(),
        headers: {
          "List-Unsubscribe": `<${siteOrigin()}/api/email/unsubscribe/${r.leave_token}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
        key: `welcome:${r.id}`,
      },
    ]);
    if (result.ok) countSent(1);
    else console.error("[email] welcome not sent:", result.detail);
    // refused: nothing to try again. conflict: they have it already. Anything else is tried again next minute
    if (!result.ok && result.why !== "refused" && result.why !== "conflict") return;
    done.run(r.id);
  }
}
