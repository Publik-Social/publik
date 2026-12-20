// Run once a day (cron or a systemd timer): trial reminders, trials that
// ended, cancelled plans that ran out, and paused Publiks due for deletion.
import { config } from "./lib/config.mjs";
import { db, update, log, isoIn } from "./lib/db.mjs";
import { send, mails, handle } from "./lib/mail.mjs";

export async function daily(now = new Date()) {
  const nowIso = now.toISOString();
  const done = [];
  const rows = (sql, ...a) => db.prepare(sql).all(...a);

  // Reminder on day N of the trial (default day 10 of 14).
  const remindBefore = isoIn(config.trialDays - config.reminderDay, now);
  for (const s of rows("SELECT * FROM signups WHERE status = 'trial' AND reminded_at IS NULL AND trial_ends_at <= ?", remindBefore)) {
    await send(...mails.reminder(s, s.token));
    update(s.id, { reminded_at: nowIso });
    log(s.id, "reminded");
    done.push(`reminded ${s.address}`);
  }

  // Trial over without payment: pause.
  for (const s of rows("SELECT * FROM signups WHERE status = 'trial' AND trial_ends_at <= ?", nowIso)) {
    update(s.id, { status: "paused", paused_at: nowIso });
    log(s.id, "paused", "trial ended");
    await send(...mails.paused(s, s.token));
    await send(...mails.adminPaused(s));
    done.push(`paused ${s.address}`);
  }

  // Cancelled and the paid month is over: pause.
  for (const s of rows("SELECT * FROM signups WHERE status = 'cancelled' AND paid_until <= ?", nowIso)) {
    update(s.id, { status: "paused", paused_at: nowIso });
    log(s.id, "paused", "cancelled plan ran out");
    await send(...mails.adminPaused(s));
    done.push(`paused ${s.address}`);
  }

  // Paused long enough: tell Anna once that it can be deleted.
  const keepUntil = isoIn(-config.pausedKeepDays, now);
  for (const s of rows(`SELECT * FROM signups WHERE status = 'paused' AND paused_at <= ?
      AND NOT EXISTS (SELECT 1 FROM events e WHERE e.signup_id = signups.id AND e.kind = 'delete_due'
        AND e.id > (SELECT MAX(id) FROM events WHERE signup_id = signups.id AND kind = 'paused'))`, keepUntil)) {
    log(s.id, "delete_due");
    await send(config.adminEmail, `Ready to delete: ${s.address}`,
      `${handle(s)} has been paused for ${config.pausedKeepDays} days. Delete the site, then run:\n  npm run admin -- deleted ${s.address}`);
    done.push(`delete due ${s.address}`);
  }
  return done;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  daily().then((d) => console.log(d.length ? d.join("\n") : "nothing to do"));
}
