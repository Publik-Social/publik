/**
 * An event in an essay's email: where its link stood on a line of its own,
 * the card that readers see on the page (components/events/invitation-card),
 * as tables. The button leads to the event's page, since an email can't take
 * an answer itself.
 */
import { siteOrigin } from "@/lib/email/config";
import { esc, SANS, SERIF } from "@/lib/email/letter";
import { coverPath, type EventRow } from "@/lib/events/events";
import { eventAt, invitationTo, type Invitation } from "@/lib/events/invitation";
import { linesThatAreLinks } from "@/lib/link-lines";

type Card = { event: EventRow; shown: Invitation; url: string };

/** What the button says and where it leads. An event that's over with nothing to watch has none. */
function buttonOf({ shown, url }: Card): { label: string; url: string } | null {
  if (shown.open) return { label: "Answer", url };
  return shown.recording ? { label: "Watch it", url: shown.recording } : null;
}

function cardHtml(card: Card): string {
  const { event, shown, url } = card;
  const button = buttonOf(card);
  const line = (size: number, colour: string, rest = "") => `font-family:${SANS};font-size:${size}px;line-height:1.5;color:${colour};word-break:break-word;${rest}`;
  return `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" class="n" style="margin:28px 0 30px;border:1px solid #E3DED4;border-radius:18px;border-collapse:separate;overflow:hidden;">
<tr><td style="padding:0;font-size:0;line-height:0;"><a href="${esc(url)}"><img src="${esc(siteOrigin() + coverPath(event))}" width="530" alt="" style="display:block;width:100%;max-width:100%;height:auto;border:0;border-radius:17px 17px 0 0;"></a></td></tr>
<tr><td style="padding:20px 24px 24px;">
<div class="v" style="${line(14, shown.cancelled ? "#B3261E" : "#2B55A3", "font-weight:600;")}">${esc(shown.status)}</div>
<div style="margin:2px 0 0;font-family:${SERIF};font-size:29px;line-height:1.15;letter-spacing:-0.018em;"><a class="i" href="${esc(url)}" style="color:#0F1D36;text-decoration:none;">${esc(shown.title)}</a></div>
${shown.when ? `<div class="i" style="margin:10px 0 0;${line(15, "#0F1D36", "font-weight:600;")}">${esc(shown.when)}</div>` : ""}${shown.more ? `<div class="m" style="${line(15, "#5F6677")}">${esc(shown.more)}</div>` : ""}
${button ? `<div style="margin:18px 0 0;"><a class="b" href="${esc(button.url)}" style="display:block;background:#0F1D36;border-radius:12px;font-family:${SANS};font-size:16px;font-weight:500;line-height:48px;color:#FFFFFF;text-align:center;text-decoration:none;">${button.label}</a></div>` : ""}${shown.open ? `<div class="m" style="margin:10px 0 0;text-align:center;${line(14, "#5F6677")}">You don’t need an account.</div>` : ""}
</td></tr></table>`;
}

function cardText(card: Card): string {
  const { shown, url } = card;
  const button = buttonOf(card);
  return [shown.status, shown.title, shown.when, shown.more, button ? `${button.label}: ${button.url}` : url].filter(Boolean).join("\n");
}

/**
 * The essay with a mark where each event goes, so that styling and cleaning
 * the text around it leaves the card alone, and what puts the cards there.
 */
export function eventCards(html: string, now = Date.now()): { html: string; inEmail: (html: string) => string; inText: (text: string) => string } {
  const cards: Card[] = [];
  const marked = linesThatAreLinks(html, ({ href, words }) => {
    const event = /\s/.test(words) ? null : eventAt(href);
    if (!event) return null;
    cards.push({ event, shown: invitationTo(event, now), url: `${siteOrigin()}/events/${event.slug}` });
    return `<p>${MARK}${cards.length - 1}${MARK}</p>`;
  });
  return {
    html: marked,
    inEmail: (made) => made.replace(new RegExp(`<p[^>]*>${MARK}(\\d+)${MARK}</p>`, "g"), (_, n: string) => (cards[+n] ? cardHtml(cards[+n]) : "")),
    inText: (text) => text.replace(new RegExp(`${MARK}(\\d+)${MARK}`, "g"), (_, n: string) => (cards[+n] ? cardText(cards[+n]) : "")),
  };
}

/** a private-use character: nobody types it */
const MARK = "\uE0E5";
