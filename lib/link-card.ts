/**
 * The card a link in a post becomes: which link gets one, and what the
 * card holds. Safe for the browser; looking it up is lib/link-cards.
 */
import { splitTrailingHashtags } from "@/lib/hashtags";
import { findVideoLink } from "@/lib/video-links";

export type LinkCard = { url: string; title: string; text: string | null; image: string | null };

const URL_IN_TEXT = /https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g;

/**
 * The address in a post's text that gets the card: the one it ends with,
 * else the first. None when a video in it already plays in place.
 */
export function linkIn(text: string | null | undefined): string | null {
  if (!text || findVideoLink(text)) return null;
  const { text: written } = splitTrailingHashtags(text);
  const links = [...written.matchAll(URL_IN_TEXT)].map((m) => m[0]);
  return links.find((url) => written.trimEnd().endsWith(url)) ?? links[0] ?? null;
}

/** The words over a card: the address they end with is in the card already. */
export function withoutCardLink(text: string, card: LinkCard | null | undefined): string {
  const words = text.trimEnd();
  return card && words.endsWith(card.url) ? words.slice(0, -card.url.length).trimEnd() : text;
}

export function cardHost(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}
