/**
 * A podcast episode as it travels the fediverse: a Note with the audio file
 * attached, so Mastodon shows the words and a player. For another Publik,
 * the first paragraph carries the episode's facts as a data attribute (as
 * stories do with their look); anything else just reads the text.
 */
import { decodeEntities, stripHtml } from "@/lib/text";
import { formatLength } from "@/lib/time-code";

export type EpisodeCard = {
  number: number;
  title: string;
  show: string;
  seconds: number | null;
  lead: "text" | "picture";
  quote: string | null;
  quoteAt: number | null;
  /** the sound, the chosen picture and the episode's own page */
  audio: string;
  picture: string | null;
  url: string;
  /** replies this episode answers: their addresses, and from when */
  answers: { uri: string; at: number | null }[];
};

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\n/g, "<br/>");

export function episodeNoteHtml(card: EpisodeCard, notes: string): string {
  const facts = `data-publik-episode="${escapeHtml(JSON.stringify(card))}"`;
  const title = `<strong>${escapeHtml(card.title)}</strong><br/>${escapeHtml(card.show)}, episode ${card.number}${card.seconds ? `, ${formatLength(card.seconds)}` : ""}`;
  return (
    (card.quote ? `<p ${facts}>“${escapeHtml(card.quote)}”</p><p>${title}</p>` : `<p ${facts}>${title}</p>`) +
    (notes ? `<p data-publik-notes="1">${escapeHtml(notes)}</p>` : "") +
    `<p><a href="${escapeHtml(card.url)}">${escapeHtml(card.url.replace(/^https?:\/\//, ""))}</a></p>`
  );
}

const web = (v: unknown): string | null => (typeof v === "string" && /^https?:\/\/[^\s"<>]+$/.test(v) ? v : null);
const words = (v: unknown, max: number): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const seconds = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);

/** The episode in a stored object from another Publik, or null. Everything in it is checked: anyone can send one. */
export function episodeOf(objectJson: string | null | undefined): (EpisodeCard & { notes: string }) | null {
  if (!objectJson?.includes("data-publik-episode")) return null;
  try {
    const o = JSON.parse(objectJson) as Record<string, unknown>;
    const map = o.contentMap && typeof o.contentMap === "object" ? Object.values(o.contentMap) : [];
    const html = [o.content, ...map].flat().find((v): v is string => typeof v === "string" && v.includes("data-publik-episode"));
    const facts = html && /^<p data-publik-episode="([^"]*)">/.exec(html);
    if (!facts) return null;
    const e = JSON.parse(decodeEntities(facts[1])) as Record<string, unknown>;
    const title = words(e.title, 200);
    const audio = web(e.audio);
    const url = web(e.url);
    const number = seconds(e.number);
    if (!title || !audio || !url || number == null) return null;
    const quote = words(e.quote, 400);
    return {
      number,
      title,
      show: words(e.show, 150) ?? new URL(url).host,
      seconds: seconds(e.seconds),
      lead: e.lead === "picture" ? "picture" : "text",
      quote,
      quoteAt: quote ? seconds(e.quoteAt) : null,
      audio,
      picture: web(e.picture),
      url,
      answers: (Array.isArray(e.answers) ? e.answers : [])
        .slice(0, 200)
        .flatMap((a: { uri?: unknown; at?: unknown } | null) => (web(a?.uri) ? [{ uri: web(a?.uri)!, at: seconds(a?.at) }] : [])),
      notes: stripHtml(/<p data-publik-notes="1">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? ""),
    };
  } catch {
    return null;
  }
}
