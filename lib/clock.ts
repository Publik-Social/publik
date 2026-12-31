/**
 * What Publik does on its own every minute: publish scheduled essays, send
 * essay emails that are due and the welcome email to new readers, forget unconfirmed addresses, and once an hour
 * ask Mollie and Stripe about payments they haven't told us about, and the
 * host (if any) what the owner's plan includes. A paused copy publishes and sends nothing
 * until it is back. On Mondays groups send their weekly issue, and members
 * who joined with an email hear about new posts (lib/group-mail).
 * An import a restart cut short goes on. People she follows are asked now
 * and then whether they moved, and the blogs she follows whether they have
 * something new (lib/blogs). Links in her own posts get their cards
 * (lib/link-cards), and people she quotes are asked again when their server
 * was away (lib/quote-exchange). Guests of her events get their reminder the
 * day before (lib/events/post). Once a day a copy she runs herself looks for a
 * newer release (lib/version), and emails her about a security fix if she
 * asked for that (lib/update-email). It also tells publik.social when she
 * wants to be suggested to others, or no longer does (lib/suggest).
 *
 * The timer starts in instrumentation.ts and calls POST /api/clock on this
 * same server, so the work runs like any request, with the federation and
 * page cache the rest of the app uses. The key is made at start-up and
 * never leaves the process, so nobody else can call it.
 */
import { refreshBlogs } from "@/lib/blogs";
import { prepareOwnCards } from "@/lib/link-cards";
import { askAgain } from "@/lib/quote-exchange";
import { checkCommunityHourly } from "@/lib/community";
import { dropUnconfirmed } from "@/lib/email/readers";
import { sendDueMailings } from "@/lib/email/mailings";
import { dropUnconfirmedComments } from "@/lib/comments";
import { dropUnconfirmedIntroductions } from "@/lib/introductions";
import { endMonths } from "@/lib/support/months";
import { sendWelcomes } from "@/lib/email/welcome";
import { runEvents } from "@/lib/events/post";
import { runGroupMail } from "@/lib/group-mail";
import { isPaused } from "@/lib/paused";
import { publishDue } from "@/lib/schedule";
import { checkSupport } from "@/lib/support/supporters";
import { askForMoves } from "@/lib/moves";
import { tellSuggestions } from "@/lib/suggest";
import { sendUpdateEmail } from "@/lib/update-email";
import { checkForUpdate } from "@/lib/version";
import { resumeImports } from "@/lib/importing/imports";
import { endOwnMemberships, fillHostFeed, sendWeeklyIssues } from "@/federation/groups";

const state = ((globalThis as { __publikClockRun?: { running: boolean } }).__publikClockRun ??= { running: false });

/** One round. Skipped while the last one is still going (a long mailing). */
export async function tick(): Promise<{ published: number }> {
  if (state.running) return { published: 0 };
  state.running = true;
  try {
    await checkCommunityHourly();
    if (isPaused()) {
      await checkSupport(true);
      return { published: 0 };
    }
    const published = await publishDue();
    await sendDueMailings();
    await sendWelcomes();
    dropUnconfirmed();
    dropUnconfirmedComments();
    dropUnconfirmedIntroductions();
    await endMonths();
    await checkSupport(false);
    await runEvents();
    endOwnMemberships();
    await fillHostFeed();
    await sendWeeklyIssues();
    await runGroupMail();
    await resumeImports();
    await askForMoves();
    await refreshBlogs();
    await prepareOwnCards();
    await askAgain();
    await checkForUpdate();
    await sendUpdateEmail();
    await tellSuggestions();
    return { published };
  } finally {
    state.running = false;
  }
}
