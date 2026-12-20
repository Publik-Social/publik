/**
 * Once a day (POST /api/signup/daily from cron): trial reminders, trials
 * that ended, cancelled plans that ran out, and paused Publiks due for
 * deletion.
 */
import { site } from "@/lib/site";
import { all, update, log, isoIn } from "@/lib/signup/store";
import { send, mails, handle } from "@/lib/signup/mail";

export async function daily(now = new Date()): Promise<string[]> {
  const nowIso = now.toISOString();
  const done: string[] = [];
  const rows = all;

  // Reminder on day N of the trial (default day 10 of 14).
  const remindBefore = isoIn(site.trialDays - site.reminderDay, now);
  for (const s of rows("SELECT * FROM signups WHERE status = 'trial' AND reminded_at IS NULL AND trial_ends_at <= ?", remindBefore)) {
    await send(mails.reminder(s, s.token));
    update(s.id, { reminded_at: nowIso });
    log(s.id, "reminded");
    done.push(`reminded ${s.address}`);
  }

  // Trial over without payment: pause.
  for (const s of rows("SELECT * FROM signups WHERE status = 'trial' AND trial_ends_at <= ?", nowIso)) {
    update(s.id, { status: "paused", paused_at: nowIso });
    log(s.id, "paused", "trial ended");
    await send(mails.paused(s, s.token));
    await send(mails.adminPaused(s));
    done.push(`paused ${s.address}`);
  }

  // Cancelled and the paid month is over: pause.
  for (const s of rows("SELECT * FROM signups WHERE status = 'cancelled' AND paid_until <= ?", nowIso)) {
    update(s.id, { status: "paused", paused_at: nowIso });
    log(s.id, "paused", "cancelled plan ran out");
    await send(mails.adminPaused(s));
    done.push(`paused ${s.address}`);
  }

  // Paused long enough: tell Anna once that it can be deleted.
  const keepUntil = isoIn(-site.pausedKeepDays, now);
  for (const s of rows(`SELECT * FROM signups WHERE status = 'paused' AND paused_at <= ?
      AND NOT EXISTS (SELECT 1 FROM signup_events e WHERE e.signup_id = signups.id AND e.kind = 'delete_due'
        AND e.id > (SELECT MAX(id) FROM signup_events WHERE signup_id = signups.id AND kind = 'paused'))`, keepUntil)) {
    log(s.id, "delete_due");
    await send({ to: site.adminEmail, subject: `Ready to delete: ${s.address}`,
      text: `${handle(s)} has been paused for ${site.pausedKeepDays} days. Delete the site, then mark it deleted on ${site.baseUrl}/settings/signups.` });
    done.push(`delete due ${s.address}`);
  }
  return done;
}

