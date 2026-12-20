// Signup and billing for hosted Publik. Runs behind Caddy, which sends
// /start*, /account/* and /mollie/* here and serves the landing page itself.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, basename } from "node:path";
import { config } from "./lib/config.mjs";
import { db, byToken, byAddress, newToken, log } from "./lib/db.mjs";
import { cleanUsername, cleanAddress, cleanEmail } from "./lib/names.mjs";
import { startPage, accountPage, notFound } from "./lib/pages.mjs";
import { send, mails } from "./lib/mail.mjs";
import { startPayment, handleWebhook, cancel } from "./lib/billing.mjs";

const MAX_BODY = 16 * 1024;

function readForm(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.setEncoding("utf8");
    req.on("data", (c) => { data += c; if (data.length > MAX_BODY) { reject(new Error("too large")); req.destroy(); } });
    req.on("end", () => resolve(Object.fromEntries(new URLSearchParams(data))));
    req.on("error", reject);
  });
}

const html = (res, body, status = 200) => {
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer", // account links carry a secret
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src https:; form-action 'self' https://www.mollie.com; base-uri 'none'; frame-ancestors 'none'",
  });
  res.end(body);
};
const redirect = (res, to) => { res.writeHead(303, { Location: to }); res.end(); };

// A few signups an hour per address is plenty for people and dull for bots.
const attempts = new Map();
function limited(ip) {
  const now = Date.now(), hour = 3600_000;
  const list = (attempts.get(ip) ?? []).filter((t) => now - t < hour);
  list.push(now);
  attempts.set(ip, list);
  return list.length > 5;
}
const clientIp = (req) => (config.trustProxy && req.headers["x-forwarded-for"]?.split(",")[0].trim()) || req.socket.remoteAddress;

async function postStart(req, res) {
  const f = await readForm(req);
  if (f.website) return redirect(res, "/start"); // honeypot
  const u = cleanUsername(f.username), a = cleanAddress(f.address, u.value), e = cleanEmail(f.email);
  const values = { username: u.value ?? f.username, address: f.address, email: e.value ?? f.email };
  const errors = { username: u.error, address: a.error, email: e.error };
  if (!a.error && byAddress(a.value)) errors.address = `${a.value}.${config.hostedDomain} is taken. Try another.`;
  if (errors.username || errors.address || errors.email) return html(res, startPage(values, errors), 422);
  if (limited(clientIp(req))) return html(res, startPage(values, { form: "Too many signups from here. Try again in an hour." }), 429);

  const token = newToken();
  try {
    const r = db.prepare("INSERT INTO signups (username, address, email, token) VALUES (?, ?, ?, ?)")
      .run(u.value, a.value, e.value, token);
    log(Number(r.lastInsertRowid), "signed_up");
  } catch {
    return html(res, startPage(values, { address: `${a.value}.${config.hostedDomain} is taken. Try another.` }), 422);
  }
  const s = byAddress(a.value);
  await send(...mails.welcome(s, token)).catch((err) => console.error("welcome mail", err));
  await send(...mails.adminNew(s)).catch((err) => console.error("admin mail", err));
  redirect(res, `/account/${token}?new=1`);
}

async function route(req, res) {
  const url = new URL(req.url, "http://x");
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const m = path.match(/^\/account\/([A-Za-z0-9_-]{20,})(\/pay|\/cancel)?$/);

  if (path === "/health") { res.writeHead(200); return res.end("ok"); }
  if (path === "/start" && req.method === "GET") return html(res, startPage());
  if (path === "/start" && req.method === "POST") return postStart(req, res);
  if (path.startsWith("/start/fonts/") && req.method === "GET") {
    const file = basename(path);
    if (!/^[\w-]+\.woff2$/.test(file)) return html(res, notFound(), 404);
    try {
      const data = await readFile(join(config.fontsDir, file));
      res.writeHead(200, { "Content-Type": "font/woff2", "Cache-Control": "public, max-age=31536000, immutable" });
      return res.end(data);
    } catch { return html(res, notFound(), 404); }
  }
  if (path === "/mollie/webhook" && req.method === "POST") {
    const { id } = await readForm(req);
    if (id) {
      try { console.log("webhook", id, await handleWebhook(id)); }
      catch (err) { console.error("webhook", id, err); res.writeHead(500); return res.end(); }
    }
    res.writeHead(200); return res.end();
  }
  if (m) {
    const s = byToken(m[1]);
    if (!s) return html(res, notFound(), 404);
    if (!m[2] && req.method === "GET") {
      return html(res, accountPage(s, m[1], { justSignedUp: url.searchParams.has("new"), justPaid: url.searchParams.has("paid") }));
    }
    if (m[2] === "/pay" && req.method === "POST" && ["trial", "paused", "cancelled"].includes(s.status)) {
      try { return redirect(res, await startPayment(s)); }
      catch (err) { console.error("pay", err); return html(res, accountPage(s, m[1], { error: "We couldn't start the payment. Please try again in a moment." }), 502); }
    }
    if (m[2] === "/cancel" && req.method === "POST" && s.status === "active") {
      try { await cancel(s); return redirect(res, `/account/${m[1]}`); }
      catch (err) { console.error("cancel", err); return html(res, accountPage(s, m[1], { error: "We couldn't cancel right now. Please try again, or reply to any of our emails." }), 502); }
    }
    return redirect(res, `/account/${m[1]}`);
  }
  if (path === "/") return redirect(res, "/start");
  html(res, notFound(), 404);
}

export const server = createServer((req, res) => {
  route(req, res).catch((err) => {
    console.error(err);
    if (!res.headersSent) { res.writeHead(500); res.end("Something went wrong."); }
  });
});

if (import.meta.url === `file://${process.argv[1]}`) {
  server.listen(config.port, () => console.log(`signup listening on ${config.port}`));
}
