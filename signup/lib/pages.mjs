import { config } from "./config.mjs";

export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const fontFace = (family, style, file, weight) =>
  `@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};font-display:swap;src:url("/start/fonts/${file}") format("woff2")}`;

const css = `
${fontFace("Newsreader", "normal", "Newsreader-latin.woff2", "200 800")}
${fontFace("Newsreader", "italic", "Newsreader-Italic-latin.woff2", "200 800")}
${fontFace("Geist", "normal", "Geist-latin.woff2", "100 900")}
${fontFace("Geist Mono", "normal", "GeistMono-latin.woff2", "100 900")}
:root{color-scheme:light dark;--bg:light-dark(#FAF8F4,#0F131B);--ink:light-dark(#0F1D36,#E8ECF4);--ink2:light-dark(#2E3A52,#C9D0DD);
--muted:light-dark(#5F6677,#9AA1AF);--rule:light-dark(#DDD7CC,#262D3A);--blue:light-dark(#2B55A3,#9DB7EC);--card:light-dark(#fff,#161B25);
--bad:light-dark(#A3322B,#F0A49E);--serif:"Newsreader",Georgia,serif;--sans:"Geist",system-ui,sans-serif;--mono:"Geist Mono",ui-monospace,monospace}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:400 18px/1.55 var(--serif);-webkit-font-smoothing:antialiased}
a{color:inherit}
.w{max-width:560px;margin:0 auto;padding:0 20px 80px}
.mast{display:flex;justify-content:space-between;align-items:center;height:76px;max-width:1240px;margin:0 auto;padding:0 max(20px,4vw)}
.wm{font:400 30px var(--serif);letter-spacing:-.02em;text-decoration:none}
h1{font:380 clamp(38px,7vw,56px)/1.04 var(--serif);letter-spacing:-.025em;margin:40px 0 14px}
h1 i{font-weight:340}
.lead{font-size:20px;color:var(--ink2);margin:0 0 28px}
.card{background:var(--card);border:1px solid var(--rule);border-radius:16px;padding:24px}
label{display:block;font:500 14px var(--sans);margin:0 0 6px}
.field{margin:0 0 20px}
.input{display:flex;align-items:center;border:1px solid var(--rule);border-radius:12px;background:var(--bg);overflow:hidden}
.input:focus-within{outline:2px solid var(--blue);outline-offset:2px}
.input span{font:16px var(--sans);color:var(--muted);padding:0 12px;white-space:nowrap}
input[type=text],input[type=email]{flex:1;width:100%;border:0;background:none;color:var(--ink);font:16px var(--sans);padding:12px;outline:none}
.input span+input{padding-left:0}
.hint{font:13.5px/1.45 var(--sans);color:var(--muted);margin:6px 0 0}
.err{font:13.5px/1.45 var(--sans);color:var(--bad);margin:6px 0 0}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 22px;border-radius:999px;font:500 15px var(--sans);
text-decoration:none;border:1px solid var(--ink);cursor:pointer;background:none;color:inherit}
.btn.p{background:var(--ink);color:var(--bg)}
.btn:focus-visible{outline:2px solid var(--blue);outline-offset:3px}
.fine{font:13.5px/1.5 var(--sans);color:var(--muted);margin:14px 0 0}
.k{font:500 11px/1.4 var(--mono);letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.addr{font:400 clamp(22px,5vw,30px)/1.2 var(--serif);word-break:break-all;margin:6px 0 18px}
.addr i{color:var(--blue)}
dl{display:grid;grid-template-columns:auto 1fr;gap:8px 20px;font:15px var(--sans);margin:0 0 20px}
dt{color:var(--muted)}dd{margin:0}
.note{border-left:2px solid var(--blue);padding:2px 0 2px 14px;margin:0 0 24px;font:15px/1.5 var(--sans);color:var(--ink2)}
.hp{position:absolute;left:-9999px}
.row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
form.inline{display:inline}
`;

export const layout = (title, body) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)} · Publik</title>
<link rel="icon" href="https://publik.social/favicon.svg" type="image/svg+xml"><style>${css}</style></head>
<body><header class="mast"><a class="wm" href="https://${config.hostedDomain}/">Publik</a></header>
<main class="w">${body}</main></body></html>`;

const field = (name, label, { value, error, hint, prefix, suffix, type = "text", ...attrs }) => `
<div class="field"><label for="${name}">${label}</label>
<div class="input">${prefix ? `<span>${prefix}</span>` : ""}<input type="${type}" id="${name}" name="${name}" value="${esc(value)}"
${Object.entries(attrs).map(([k, v]) => `${k}="${esc(v)}"`).join(" ")}${error ? ' aria-invalid="true"' : ""} aria-describedby="${name}-h">${suffix ? `<span>${suffix}</span>` : ""}</div>
${error ? `<p class="err" id="${name}-h">${esc(error)}</p>` : `<p class="hint" id="${name}-h">${hint}</p>`}</div>`;

export const startPage = (v = {}, e = {}) => layout("Start your Publik", `
<h1>Start your <i>Publik</i></h1>
<p class="lead">14 days free, no card needed. Then €${config.priceLabel} a month, or stop any time.</p>
<form class="card" method="post" action="/start" novalidate>
${field("username", "Username", { value: v.username, error: e.username, prefix: "@", autocomplete: "username", autocapitalize: "none", spellcheck: "false", maxlength: 30, required: "",
  hint: "Your name, a nickname, anything you like. Letters, numbers and underscores." })}
${field("address", "Address", { value: v.address, error: e.address, suffix: `.${config.hostedDomain}`, autocapitalize: "none", spellcheck: "false", maxlength: 30,
  hint: "Where your Publik lives. Leave empty to use your username. This is hard to change later, so choose with care." })}
${field("email", "Email", { value: v.email, error: e.email, type: "email", autocomplete: "email", maxlength: 254, required: "",
  hint: "For your setup link and receipts. Never shared." })}
<p class="hp" aria-hidden="true"><label for="website">Leave this empty</label><input type="text" id="website" name="website" tabindex="-1" autocomplete="off"></p>
${e.form ? `<p class="err">${esc(e.form)}</p>` : ""}
<button class="btn p" type="submit">Start your free trial</button>
<p class="fine">Your data is stored in the EU. You can download everything at any time. We never sell it or use it to train AI.</p>
</form>`);

const fmt = (iso) => iso ? new Date(iso).toLocaleDateString("en-GB",
  { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Stockholm" }) : "";

export function accountPage(s, token, { justSignedUp, justPaid, error } = {}) {
  const domain = config.hostedDomain;
  const address = `<p class="addr">@${esc(s.username)}@<i>${esc(s.address)}</i>.${esc(domain)}</p>`;
  const siteLink = `<a href="https://${esc(s.address)}.${esc(domain)}">${esc(s.address)}.${esc(domain)}</a>`;
  const pay = (label) => `<form method="post" action="/account/${esc(token)}/pay"><button class="btn p" type="submit">${label}</button></form>`;
  let status = "", actions = "";
  switch (s.status) {
    case "waiting":
      status = `<p class="note">We're setting up your Publik. You'll get an email with a setup link within a day. Your 14 free days start then.</p>`;
      break;
    case "trial":
      status = `<dl><dt>Site</dt><dd>${siteLink}</dd><dt>Free trial</dt><dd>until ${fmt(s.trial_ends_at)}</dd></dl>`;
      actions = pay(`Add payment, €${esc(config.priceLabel)} a month`) +
        `<p class="fine">Your first month starts when the trial ends, not today. Pay by card, SEPA direct debit or Klarna.</p>`;
      break;
    case "active":
      status = `<dl><dt>Site</dt><dd>${siteLink}</dd><dt>Plan</dt><dd>€${esc(config.priceLabel)} a month</dd><dt>Paid until</dt><dd>${fmt(s.paid_until)}</dd></dl>`;
      actions = `<form method="post" action="/account/${esc(token)}/cancel"><button class="btn" type="submit">Cancel subscription</button></form>
<p class="fine">If you cancel, your Publik stays online until ${fmt(s.paid_until)} and you can download everything.</p>`;
      break;
    case "cancelled":
      status = `<dl><dt>Site</dt><dd>${siteLink}</dd><dt>Cancelled</dt><dd>online until ${fmt(s.paid_until)}</dd></dl>`;
      actions = pay(`Start again, €${esc(config.priceLabel)} a month`);
      break;
    case "paused":
      status = `<p class="note">Your Publik is paused. You can still sign in and download everything until ${fmt(new Date(new Date(s.paused_at).getTime() + config.pausedKeepDays * 864e5).toISOString())}.</p>`;
      actions = pay(`Start it again, €${esc(config.priceLabel)} a month`);
      break;
    default:
      status = `<p class="note">This Publik has been deleted.</p>`;
  }
  return layout("Your Publik", `
<h1>Your <i>Publik</i></h1>
${justSignedUp ? `<p class="lead">Thanks! Check your email: we've sent you a link to this page. Keep it, it's how you manage your Publik.</p>` : ""}
${justPaid ? `<p class="note">Thank you. It can take a minute for the payment to show here.</p>` : ""}
${error ? `<p class="err">${esc(error)}</p>` : ""}
<div class="card">${address}${status}<div class="row">${actions}</div></div>`);
}

export const notFound = () => layout("Not found", `<h1>Not <i>found</i></h1><p class="lead">This link doesn't work. Check the latest email from us, or start again at <a href="/start">publik.social/start</a>.</p>`);
