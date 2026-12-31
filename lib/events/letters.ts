/**
 * What guests of an event get by email. Every letter is built the same way,
 * in the order of the event's page: the picture, one line, the name, words to
 * the person, the day, the place, a button, and why they got it. The button opens
 * their own page; nothing is answered by opening it.
 */
import { siteOrigin, siteHost } from "@/lib/email/config";
import { creditHtml, creditLine, creditText, type Credit } from "@/lib/email/credit";
import { C, esc, SANS, SERIF, type Letter } from "@/lib/email/letter";
import { coverPath, guestPath, isOnline, joinLink, openPlace, whenOf, type EventRow } from "@/lib/events/events";
import type { Guest } from "@/lib/events/guests";
import { clock, day, hours, zoneName } from "@/lib/events/time";
import { getProfile } from "@/lib/profile";

export const hostName = (): string => getProfile().name || siteHost();
/** "Lea" */
export const hostFirst = (): string => hostName().split(/\s+/)[0];
/** "both of you", "all 3 of you" */
const together = (n: number) => (n === 2 ? "both of you" : `all ${n} of you`);
const hi = (g: Guest) => (g.name ? `Hi ${g.name.split(/\s+/)[0]}!` : "Hi!");

type Button = { label: string; url: string };
type Parts = {
  subject: string;
  /** the line above the name, as on the event's page; `bad` in red */
  status: string;
  bad?: boolean;
  /** to the guest */
  say: string[];
  /** someone's own words, set as a quote; hers come with her face */
  words?: { text: string; hers: boolean };
  event: EventRow;
  /** the exact address and the link are for people who said yes */
  kept: boolean;
  buttons: Button[];
  /** what the event is about, under the button as on its page: for someone who hasn't seen it */
  about?: boolean;
  foot: string;
  /** a link after it */
  footLink?: Button;
  /** Publik's own mark: whole on an invitation, otherwise a line */
  credit?: Credit;
};

const RED = "#B3261E";
const WIDTH = 560;
const br = (text: string) => esc(text).replace(/\n/g, "<br>");
const sans = (size: number, colour: string, rest = "") => `font-family:${SANS};font-size:${size}px;line-height:1.5;color:${colour};word-break:break-word;${rest}`;
const table = (inside: string, rest = "") => `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0"${rest}>${inside}</table>`;
const gap = (px: number) => `<div style="height:${px}px;line-height:${px}px;font-size:1px;">&nbsp;</div>`;

/** Her picture, an arch like everywhere in Publik. */
function face(): string {
  const src = getProfile().avatarUrl;
  if (!src?.startsWith("/api/media/")) return "";
  return `<td width="1" valign="top" style="padding:0 14px 0 0;"><img src="${esc(siteOrigin() + src)}/email" width="44" height="51" alt="" style="display:block;border:0;width:44px;height:51px;object-fit:cover;border-radius:22px 22px 5px 5px;"></td>`;
}

/**
 * One event as an email: a card with the picture across its top and then the
 * same lines as the event's page. Publik's letters load from this site; apps
 * that don't fetch them (Gmail, Outlook) show Georgia and their own sans.
 */
function letter({ subject, status, bad, say, words, event, kept, buttons, about, foot, footLink, credit = "line" }: Parts): Letter {
  const now = Date.now();
  const when = whenOf(event);
  const date = day(event.starts_at, event.zone, now);
  const time = hours(when) + (joinLink(event) ? `, ${zoneName(event.zone)}` : "");
  const link = kept ? joinLink(event) : null;
  // the exact address over the part of town everyone may know
  const place = isOnline(event) ? (link ? [] : ["Online"]) : [kept && event.address, link ? event.place : openPlace(event)].filter((p): p is string => Boolean(p));
  const strong = sans(16, C.ink, "font-weight:600;");
  const soft = sans(15, C.muted);

  const placeHtml = place.map((line, n) => `<div style="${n === 0 ? strong : soft}">${esc(line)}</div>`).join("");
  const linkHtml =
    link &&
    `<div style="${strong}"><a href="${esc(link)}" style="color:${C.blue};">${esc(link.replace(/^https?:\/\//i, ""))}</a></div><div style="${soft}">${isOnline(event) ? "Online" : "Join online"}</div>`;
  const row = (inside: string) => `<tr><td style="padding:14px 0;border-top:1px solid ${C.line};">${inside}</td></tr>`;
  const facts = table(
    row(`<div style="${strong}">${esc(date)}</div><div style="${soft}">${esc(time)}</div>`) +
      (placeHtml && row(placeHtml)) +
      (linkHtml ? row(linkHtml) : "") +
      (event.getting_in && !event.cancelled_at ? row(`<div style="${strong}">Getting in</div><div style="${soft}">${br(event.getting_in)}</div>`) : ""),
  );
  const quote = words
    ? table(`<tr>${words.hers ? face() : ""}<td valign="middle" style="font-family:${SERIF};font-style:italic;font-size:21px;line-height:1.4;color:${C.ink};word-break:break-word;">${br(words.text)}</td></tr>`) + gap(20)
    : "";
  const button = (b: Button, solid: boolean) =>
    `<table role="presentation" class="wide" border="0" cellpadding="0" cellspacing="0" align="left" style="margin:0 10px 10px 0;"><tr><td align="center" bgcolor="${solid ? C.ink : C.soft}" style="background:${solid ? C.ink : C.soft};border-radius:12px;"><a href="${esc(b.url)}" style="display:block;padding:0 28px;font-family:${SANS};font-size:16px;font-weight:500;line-height:50px;color:${solid ? C.paper : C.ink};text-decoration:none;">${esc(b.label)}</a></td></tr></table>`;

  const font = (family: string, file: string, style = "normal") =>
    `@font-face{font-family:'${family}';font-style:${style};font-weight:200 800;src:url(${siteOrigin()}/fonts/${file}-latin.woff2) format('woff2');}`;
  const line = credit === "line" ? creditLine() : null;
  const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${esc(subject)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><style>*{font-family:Georgia,serif;}</style><![endif]-->
<!--[if !mso]><!--><style>${font("Newsreader", "Newsreader")}${font("Newsreader", "Newsreader-Italic", "italic")}${font("Geist", "Geist")}</style><!--<![endif]-->
<style>
:root{color-scheme:light only;supported-color-schemes:light only;}
body{margin:0;padding:0;width:100% !important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
@media (max-width:600px){.in{padding:24px 22px 14px !important;}.title{font-size:34px !important;}.wide{width:100% !important;margin-right:0 !important;}}
</style>
</head>
<body style="margin:0;padding:0;background:${C.paper};">
${table(
  `<tr><td align="center" style="padding:28px 12px 44px;">
<!--[if mso]><table role="presentation" width="${WIDTH}" align="center" border="0" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="max-width:${WIDTH}px;margin:0 auto;">
<tr><td bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.line};border-radius:20px;overflow:hidden;">
<img src="${esc(siteOrigin() + coverPath(event))}" width="${WIDTH}" alt="" style="display:block;width:100%;height:auto;border:0;border-radius:19px 19px 0 0;">
${table(`<tr><td class="in" style="padding:32px 36px 24px;">
<div style="${sans(15, bad ? RED : C.blue, "font-weight:600;")}">${esc(status)}</div>
<h1 class="title" style="margin:4px 0 20px;font-family:${SERIF};font-size:42px;font-weight:400;line-height:1.06;letter-spacing:-0.022em;color:${C.ink};word-break:break-word;">${esc(event.title)}</h1>
${say.map((text) => `<p style="margin:0 0 18px;${sans(16, C.ink2)}">${br(text)}</p>`).join("\n")}
${quote}${facts}
${gap(10)}
${table(`<tr><td>${buttons.map((b, n) => button(b, n === 0)).join("")}</td></tr>`)}
${about && event.about ? `${gap(12)}<div style="${strong}margin:0 0 4px;">About</div><div style="${sans(16, C.ink2)}margin:0 0 12px;">${br(event.about)}</div>` : ""}
</td></tr>`)}
</td></tr>
<tr><td style="padding:20px 24px 0;${sans(13, C.muted)}">${esc(foot)}${footLink ? `<br><a href="${esc(footLink.url)}" style="color:${C.muted};text-decoration:underline;">${esc(footLink.label)}</a>` : ""}${line ? `<div style="padding:12px 0 0;">Sent ${line}</div>` : ""}</td></tr>
${credit === "whole" ? `<tr><td style="padding:0 24px;">${creditHtml()}</td></tr>` : ""}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>`,
  ` bgcolor="${C.paper}" style="background:${C.paper};"`,
)}
</body>
</html>`;
  const mark = creditText(credit);
  const text =
    [
      status,
      ...say,
      ...(words ? [words.text] : []),
      [event.title, date, time, ...place, ...(link ? [isOnline(event) ? link : `Join online: ${link}`] : [])].join("\n"),
      ...(event.getting_in && !event.cancelled_at ? [`Getting in: ${event.getting_in}`] : []),
      ...buttons.map((b) => `${b.label}:\n${b.url}`),
      ...(about && event.about ? [`About\n${event.about}`] : []),
      foot,
      ...(footLink ? [`${footLink.label}:\n${footLink.url}`] : []),
      ...(mark ? [mark] : []),
    ].join("\n\n") + "\n";
  return { subject, html, text };
}

const own = (event: EventRow, guest: Guest, query = "") => siteOrigin() + guestPath(event.slug, guest.token) + query;

const FOOT = {
  yes: "You get this because you said you’re coming.",
  maybe: "You get this because you said maybe.",
  wait: "You get this because you asked to know when there’s room.",
  no: "",
};

/** From her to someone she knows. The only email they get about the event, unless they answer. */
export function inviteLetter(event: EventRow, guest: Guest, data: { text?: string }, stop: string): Letter {
  return letter({
    subject: `${hostName()} invites you: ${event.title}`,
    status: `${hostName()} invites you`,
    // her message as she wrote it, and nothing in her name that she didn't write
    say: [],
    ...(data.text && { words: { text: data.text, hers: true } }),
    event,
    kept: false,
    buttons: [{ label: "Answer", url: own(event, guest) }],
    about: true,
    foot: `You don’t need an account. ${hostFirst()} typed in your address to invite you, and it’s deleted after the event.`,
    footLink: { label: `No more invitations from ${hostFirst()}`, url: stop },
    credit: "whole",
  });
}

/** The one email someone gets before they press Yes. */
export function confirmLetter(event: EventRow, guest: Guest): Letter {
  const what = {
    yes: guest.people > 1 ? `and ${together(guest.people)} are on the list` : "and you’re on the list",
    maybe: `and ${hostFirst()} knows you might come`,
    wait: "and you hear from us when there’s room",
    no: "",
  }[guest.answer];
  return letter({
    subject: `One step left: ${event.title}`,
    status: "One step left",
    say: [`${hi(guest)} Open your answer and press Yes, ${what}.`],
    event,
    kept: false,
    buttons: [{ label: "Open my answer", url: own(event, guest) }],
    foot: "Wasn’t it you? Ignore this, and you won’t be put on the list.",
  });
}

/** Someone typed the address of a guest who had answered already. */
export function againLetter(event: EventRow, guest: Guest): Letter {
  return letter({
    subject: `Your answer: ${event.title}`,
    status: "Your answer",
    say: [`${hi(guest)} You’ve answered this one before. Here is your answer, if you want to look at it or change it.`],
    event,
    kept: guest.answer === "yes",
    buttons: [{ label: "Open my answer", url: own(event, guest) }],
    foot: "Wasn’t it you? Ignore this. Your answer stays as it is.",
  });
}

export function reminderLetter(event: EventRow, guest: Guest): Letter {
  return letter({
    subject: `Tomorrow: ${event.title}`,
    status: "It’s tomorrow",
    say: [`${hi(guest)} ${guest.people > 1 ? `You’re on the list, ${together(guest.people)}.` : "You’re on the list."}`],
    event,
    kept: true,
    buttons: [
      { label: "See the event", url: own(event, guest) },
      { label: "Can’t come after all", url: own(event, guest, "?change=no") },
    ],
    foot: FOOT.yes,
  });
}

/** `was`: the start before, when that is what changed. */
export function changedLetter(event: EventRow, guest: Guest, data: { was?: string; place?: boolean; link?: boolean }): Letter {
  const now = Date.now();
  const stands = guest.answer === "yes" ? "You’re still on the list, so you only need to answer if that changes." : "You only need to answer if yours changes.";
  let subject = `Changed: ${event.title}`;
  let what = "The end of it has moved.";
  if (data.was) {
    const before = day(data.was, event.zone, now);
    const after = day(event.starts_at, event.zone, now);
    subject = `${before === after ? "New time" : "New day"}: ${event.title}`;
    what = before === after ? `It starts at ${clock(event.starts_at, event.zone)}, not ${clock(data.was, event.zone)}.` : `It’s on ${after} at ${clock(event.starts_at, event.zone)}, not ${before}.`;
    if (data.place) what += " The place is new too.";
    if (data.link && event.link) what += " There’s a new link to join online.";
  } else if (data.place) {
    subject = `New place: ${event.title}`;
    what = isOnline(event) ? "There’s a new link to join." : "It’s in a new place.";
    if (data.link && event.link) what += " There’s a new link to join online too.";
  } else if (data.link) {
    subject = `${event.link ? "New link" : "Changed"}: ${event.title}`;
    what = event.link ? "There’s a new link to join online." : "You can’t join online any more.";
  }
  return letter({
    subject,
    status: subject.slice(0, subject.indexOf(":")),
    say: [`${hi(guest)} ${what} ${stands}`],
    event,
    kept: guest.answer === "yes",
    buttons: [{ label: "Change my answer", url: own(event, guest, "?change=1") }],
    foot: FOOT[guest.answer],
  });
}

export function cancelledLetter(event: EventRow, guest: Guest): Letter {
  return letter({
    subject: `Cancelled: ${event.title}`,
    status: "Cancelled",
    bad: true,
    credit: "none",
    say: [`${hi(guest)} ${event.title} is cancelled. You don’t need to do anything.`],
    ...(event.cancel_note && { words: { text: event.cancel_note, hers: true } }),
    event,
    kept: false,
    buttons: [{ label: "See the event", url: own(event, guest) }],
    foot: FOOT[guest.answer],
  });
}

/** Her own words to the guests. */
export function wordsLetter(event: EventRow, guest: Guest, data: { text?: string }): Letter {
  return letter({
    subject: `From ${hostName()}: ${event.title}`,
    status: `From ${hostName()}`,
    say: [],
    words: { text: data.text ?? "", hers: true },
    event,
    kept: guest.answer === "yes",
    buttons: [{ label: "See the event", url: own(event, guest) }],
    foot: FOOT[guest.answer],
  });
}

export function roomLetter(event: EventRow, guest: Guest): Letter {
  return letter({
    subject: `There’s room: ${event.title}`,
    status: "There’s room",
    say: [`${hi(guest)} The first to say yes gets it.`],
    event,
    kept: false,
    buttons: [{ label: "Say yes", url: own(event, guest) }],
    foot: FOOT.wait,
  });
}

/** A question from someone on the event's page, to her. */
export function questionLetter(event: EventRow, from: { name: string; email: string; text: string }): Letter {
  return letter({
    subject: `Question about ${event.title}`,
    status: `${from.name} asks`,
    say: ["Reply to this email, and your answer goes to them."],
    words: { text: from.text, hers: false },
    event,
    kept: false,
    buttons: [{ label: "See the event", url: `${siteOrigin()}/events/${event.slug}` }],
    foot: `Sent by ${from.name} (${from.email}) from the event’s page.`,
  });
}
