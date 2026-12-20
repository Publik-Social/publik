// End-to-end test against a fake Mollie. No network, no real payments.
//   npm test
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

// --- fake Mollie -----------------------------------------------------------
const fake = { customers: {}, payments: {}, subscriptions: {}, n: 0 };
const id = (p) => `${p}_${++fake.n}`;
const mollieServer = createServer(async (req, res) => {
  let body = "";
  for await (const c of req) body += c;
  const json = body ? JSON.parse(body) : {};
  assert.equal(req.headers.authorization, "Bearer test_key");
  const send = (code, data) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(data ? JSON.stringify(data) : ""); };
  const u = req.url;
  let m;
  if (req.method === "POST" && u === "/v2/customers") {
    const c = { id: id("cst"), ...json }; fake.customers[c.id] = c; return send(201, c);
  }
  if (req.method === "POST" && u === "/v2/payments") {
    const p = { id: id("tr"), status: "open", ...json, _links: { checkout: { href: "https://www.mollie.com/checkout/test" } } };
    fake.payments[p.id] = p; return send(201, p);
  }
  if (req.method === "GET" && (m = u.match(/^\/v2\/payments\/(.+)$/))) {
    return fake.payments[m[1]] ? send(200, fake.payments[m[1]]) : send(404, { detail: "no" });
  }
  if (req.method === "POST" && (m = u.match(/^\/v2\/customers\/(.+)\/subscriptions$/))) {
    const s = { id: id("sub"), customerId: m[1], status: "active", ...json }; fake.subscriptions[s.id] = s; return send(201, s);
  }
  if (req.method === "DELETE" && (m = u.match(/^\/v2\/customers\/(.+)\/subscriptions\/(.+)$/))) {
    fake.subscriptions[m[2]].status = "canceled"; return send(204);
  }
  send(404, { detail: `fake mollie: ${req.method} ${u}` });
});
await new Promise((r) => mollieServer.listen(0, r));

// --- the service, configured for the test -----------------------------------
const dir = mkdtempSync(join(tmpdir(), "signup-test-"));
const env = {
  SIGNUP_DB: join(dir, "test.sqlite"), MOLLIE_API_KEY: "test_key",
  MOLLIE_API_BASE: `http://127.0.0.1:${mollieServer.address().port}/v2`,
  ADMIN_EMAIL: "admin@example.test", SIGNUP_BASE_URL: "https://publik.social",
};
Object.assign(process.env, env);
const { server } = await import("../server.mjs");
const { outbox } = await import("../lib/mail.mjs");
const { byAddress, update } = await import("../lib/db.mjs");
const { daily } = await import("../daily.mjs");
console.log = () => {}; // keep the console-printed emails out of the test output
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;

const post = (path, form) => fetch(base + path, { method: "POST", redirect: "manual",
  headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(form) });
const get = (path) => fetch(base + path, { redirect: "manual" });
const step = (name) => process.stdout.write(`ok  ${name}\n`);

// 1. The form
let r = await get("/start");
assert.equal(r.status, 200);
assert.match(await r.text(), /Start your free trial/);
step("signup form renders");

// 2. Bad input is explained, values kept
r = await post("/start", { username: "Anna Lov", address: "-x", email: "nope" });
assert.equal(r.status, 422);
let t = await r.text();
assert.match(t, /letters, numbers or underscores/);
assert.match(t, /doesn(’|'|&#39;)t look like an email/);
assert.match(t, /value="nope"/);
step("invalid input is rejected with messages");

r = await post("/start", { username: "anna", address: "admin", email: "a@example.test" });
assert.equal(r.status, 422);
assert.match(await r.text(), /reserved/);
step("reserved addresses are refused");

// 3. A good signup
r = await post("/start", { username: "Anna_L", address: "", email: "anna@example.test" });
assert.equal(r.status, 303);
const accountPath = r.headers.get("location").replace(/\?.*$/, "");
assert.match(accountPath, /^\/account\/[\w-]{30,}$/);
let s = byAddress("anna-l");
assert.equal(s.username, "anna_l");
assert.equal(s.status, "waiting");
assert.deepEqual(outbox.map((m) => m.to), ["anna@example.test", "admin@example.test"]);
assert.match(outbox[0].text, /@anna_l@anna-l\.publik\.social/);
step("signup saved, address taken from username, welcome + admin emails sent");

r = await post("/start", { username: "other", address: "anna-l", email: "b@example.test" });
assert.equal(r.status, 422);
assert.match(await r.text(), /is taken/);
step("taken addresses are refused");

r = await post("/start", { username: "bot", address: "bot", email: "bot@example.test", website: "spam" });
assert.equal(r.status, 303);
assert.equal(byAddress("bot"), undefined);
step("honeypot catches bots");

r = await get(accountPath + "?new=1");
assert.match(await r.text(), /setting up your Publik/);
step("account page shows waiting");

// 4. Anna sets it up and marks it ready
const out = execFileSync(process.execPath, ["admin.mjs", "ready", "anna-l", "SETUP123"],
  { cwd: new URL("..", import.meta.url).pathname, env: { ...process.env, ...env }, encoding: "utf8" });
assert.match(out, /Sent the setup link/);
s = byAddress("anna-l");
assert.equal(s.status, "trial");
r = await get(accountPath);
assert.match(await r.text(), /Free trial/);
step("admin ready starts the 14-day trial");

// 5. Pay during the trial
r = await post(accountPath + "/pay", {});
assert.equal(r.status, 303);
assert.equal(r.headers.get("location"), "https://www.mollie.com/checkout/test");
const [payment] = Object.values(fake.payments);
assert.equal(payment.sequenceType, "first");
assert.equal(payment.amount.value, "9.00");
assert.equal(payment.webhookUrl, "https://publik.social/mollie/webhook");
step("pay button creates a first payment and redirects to Mollie");

// An open payment changes nothing
r = await post("/mollie/webhook", { id: payment.id });
assert.equal(r.status, 200);
assert.equal(byAddress("anna-l").status, "trial");

payment.status = "paid";
r = await post("/mollie/webhook", { id: payment.id });
assert.equal(r.status, 200);
s = byAddress("anna-l");
assert.equal(s.status, "active");
const [sub] = Object.values(fake.subscriptions);
assert.equal(sub.interval, "1 month");
const trialEnd = new Date(s.trial_ends_at);
const expected = new Date(trialEnd); expected.setUTCMonth(expected.getUTCMonth() + 1);
assert.equal(sub.startDate, expected.toISOString().slice(0, 10));
assert.equal(s.paid_until, expected.toISOString());
step("paid first payment creates a subscription starting after the trial");

const before = outbox.length;
r = await post("/mollie/webhook", { id: payment.id });
assert.equal(Object.keys(fake.subscriptions).length, 1);
assert.equal(outbox.length, before);
step("repeated webhooks are ignored");

// 6. Next month's payment
fake.payments.tr_renew = { id: "tr_renew", status: "paid", subscriptionId: sub.id, amount: { value: "9.00", currency: "EUR" } };
r = await post("/mollie/webhook", { id: "tr_renew" });
const after = new Date(expected); after.setUTCMonth(after.getUTCMonth() + 1);
assert.equal(byAddress("anna-l").paid_until, after.toISOString());
assert.match(outbox.at(-1).subject, /Receipt/);
step("monthly payments extend paid_until and send a receipt");

fake.payments.tr_fail = { id: "tr_fail", status: "failed", subscriptionId: sub.id, amount: { value: "9.00", currency: "EUR" } };
await post("/mollie/webhook", { id: "tr_fail" });
assert.deepEqual(outbox.slice(-2).map((m) => m.to), ["anna@example.test", "admin@example.test"]);
step("failed payments email the person and admin");

// 7. Cancel
r = await post(accountPath + "/cancel", {});
assert.equal(r.status, 303);
assert.equal(byAddress("anna-l").status, "cancelled");
assert.equal(sub.status, "canceled");
r = await get(accountPath);
assert.match(await r.text(), /online until/);
step("cancel stops the Mollie subscription; site stays until paid_until");

// 8. The daily job
await post("/start", { username: "maja", address: "maja", email: "maja@example.test" });
const now = new Date();
update(byAddress("maja").id, { status: "trial", trial_ends_at: new Date(now.getTime() + 3 * 864e5).toISOString() });
let done = await daily(now);
assert.deepEqual(done, ["reminded maja"]);
assert.match(outbox.at(-1).subject, /trial ends/);
assert.deepEqual(await daily(now), []);
step("day-10 reminder is sent once");

done = await daily(new Date(now.getTime() + 4 * 864e5));
assert.deepEqual(done, ["paused maja"]);
assert.equal(byAddress("maja").status, "paused");
step("trial without payment is paused");

done = await daily(new Date(now.getTime() + 40 * 864e5));
assert.deepEqual(done, ["delete due maja"]);
assert.deepEqual(await daily(new Date(now.getTime() + 41 * 864e5)), []);
// anna-l paid through trial end + 2 months (first payment + one renewal)
done = await daily(new Date(after.getTime() + 864e5));
assert.deepEqual(done, ["paused anna-l"]);
step("cancelled plan pauses when paid time runs out; deletion flagged once");

// 9. Unknown account links
r = await get("/account/" + "x".repeat(32));
assert.equal(r.status, 404);
step("unknown account links are 404");

server.close(); mollieServer.close();
process.stdout.write("\nall passed\n");
