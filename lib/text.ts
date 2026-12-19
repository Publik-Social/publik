/** Tiny text helpers. Remote HTML is untrusted — we reduce it to text for the spike. */

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
};

/**
 * Decode HTML character references in ONE pass, so `&amp;lt;` stays the
 * literal text `&lt;` instead of being decoded twice into `<`. Handles the
 * common named entities and every numeric form (`&#39;`, `&#x27;`, `&#8217;`).
 * Unknown names are left as-is. The result is plain text: React escapes it
 * again on render, so decoded `<` is safe.
 */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (match, ref: string) => {
    if (ref[0] === "#") {
      const code = ref[1] === "x" || ref[1] === "X" ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return NAMED[ref.toLowerCase()] ?? match;
  });
}

/** Remote post HTML → readable plain text: keeps paragraph and line breaks, drops tags, decodes entities. */
export function stripHtml(html: string): string {
  return decodeEntities(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n\n")
      .replace(/<[^>]*>/g, ""),
  )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
