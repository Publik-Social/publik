// Small console tool for Anna.
//   npm run admin -- list
//   npm run admin -- show <address>
//   npm run admin -- ready <address> <setup-code>   (after setting the Publik up)
//   npm run admin -- deleted <address>              (after deleting the Publik)
import { config } from "./lib/config.mjs";
import { db, byAddress, update, log, isoIn } from "./lib/db.mjs";
import { send, mails, handle } from "./lib/mail.mjs";

const [cmd, address, code] = process.argv.slice(2);
const need = () => {
  const s = byAddress(String(address ?? "").toLowerCase());
  if (!s) { console.error(`No signup for "${address}".`); process.exit(1); }
  return s;
};

if (cmd === "list") {
  const rows = db.prepare("SELECT address, username, email, status, created_at, trial_ends_at, paid_until FROM signups ORDER BY id DESC").all();
  console.table(rows);
} else if (cmd === "show") {
  const s = need();
  console.log({ ...s, token: "(hidden)", handle: handle(s) });
  console.table(db.prepare("SELECT at, kind, detail FROM events WHERE signup_id = ? ORDER BY id").all(s.id));
} else if (cmd === "ready") {
  const s = need();
  if (!code) { console.error("Give the setup code too."); process.exit(1); }
  if (s.status !== "waiting") { console.error(`${s.address} is ${s.status}, not waiting.`); process.exit(1); }
  const now = new Date();
  update(s.id, { status: "trial", ready_at: now.toISOString(), trial_ends_at: isoIn(config.trialDays, now) });
  log(s.id, "ready");
  const fresh = byAddress(s.address);
  await send(...mails.ready(fresh, s.token, code));
  console.log(`Sent the setup link to ${s.email}. Trial ends ${fresh.trial_ends_at}.`);
} else if (cmd === "deleted") {
  const s = need();
  update(s.id, { status: "deleted" });
  log(s.id, "deleted");
  console.log(`${s.address} marked as deleted.`);
} else {
  console.log("Usage: list | show <address> | ready <address> <setup-code> | deleted <address>");
}
