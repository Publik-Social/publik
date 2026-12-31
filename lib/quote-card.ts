/** Someone's post under someone else's words. Safe for the browser; the asking and checking is lib/quotes. */
export type QuoteCard = {
  /** the post's ActivityPub address, and its web page */
  uri: string;
  url: string;
  author: { uri: string; name: string | null; handle: string | null; avatar: string | null };
  /** an essay's title */
  title: string | null;
  text: string | null;
  image: { url: string; alt: string | null; video: boolean } | null;
};

/** What stands under her own post: the card once it may be shown, until then a link. */
export type OwnQuote = { card: QuoteCard | null; url: string; /** whose yes is awaited */ waitingFor: string | null };

/**
 * A quote also goes out as a line "RE: address", for apps that don't know
 * quotes. Where the card is shown that line goes.
 */
export function withoutQuoteLine(text: string): string {
  return text.replace(/^\s*RE:\s*https?:\/\/\S+[ \t]*(\n+|$)/i, "").replace(/(^|\n)\s*RE:\s*https?:\/\/\S+\s*$/i, "").trim();
}

export function quotedName(author: QuoteCard["author"]): string {
  return author.name?.replace(/:[\w-]+:/g, "").replace(/\s+/g, " ").trim() || author.handle || new URL(author.uri).host;
}
