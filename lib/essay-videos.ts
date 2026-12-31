/**
 * Videos in essays. What is stored is an ordinary link on a line of its own;
 * email, feeds, the iPhone app and other people's apps show it as that. On
 * the reading page the line becomes a player (components/essay-body), the one
 * posts have: nothing is loaded from the video site until someone presses play.
 */
import { linesThatAreLinks } from "@/lib/link-lines";
import { parseVideoUrl, type VideoLink } from "@/lib/video-links";

/**
 * The video a link stands for, or null. Only the bare address counts, or the
 * words an import gives it ("Watch on YouTube"): a line of her own words that
 * happens to be a link stays as she wrote it.
 */
export function videoOnItsOwn(href: string, words: string): VideoLink | null {
  const said = words.trim();
  return said && (!/\s/.test(said) || /^Watch on \S+$/.test(said)) ? parseVideoUrl(href) : null;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** Sanitized essay HTML with a place for a player where a video stands on its own line. The link stays inside until the player takes over. */
export const withPlayers = (html: string): string =>
  linesThatAreLinks(html, ({ href, words, link }) => {
    const video = videoOnItsOwn(href, words);
    return video && `<div data-video="${esc(video.url)}">${link}</div>`;
  });
