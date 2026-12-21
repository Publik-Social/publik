/**
 * A followers-only essay as it leaves for the fediverse.
 *
 * Mastodon turns an ActivityPub Article into its title, summary and a link.
 * For a public essay that link opens the reading page; for a followers-only
 * one it can't, since her site has no way to know a visitor follows her. So
 * those travel as a Note, which Mastodon shows in full: title and subtitle
 * open the text, and pictures are attached (Mastodon drops inline images).
 *
 * No `summary`: on a Note that is a content warning. `name`, plus the
 * p-name / p-summary classes, let another Publik show it as an essay again.
 */
const HEAD = /^\s*<h2 class="p-name">[\s\S]*?<\/h2>\s*(?:<p class="p-summary"><em>([\s\S]*?)<\/em><\/p>)?/;

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** The essay's HTML with its title and subtitle on top. */
export function essayNoteHtml(title: string, subtitle: string | null, html: string): string {
  return `<h2 class="p-name">${escapeHtml(title)}</h2>${
    subtitle ? `<p class="p-summary"><em>${escapeHtml(subtitle)}</em></p>` : ""
  }${html}`;
}

/** An essay that arrived as a Note: its subtitle (HTML) and text without the title lines. Null for anything else. */
export function essayNoteOf(object: Record<string, unknown>): { summary: string | null; html: string } | null {
  const types = Array.isArray(object.type) ? object.type : [object.type];
  if (!types.includes("Note") || object.inReplyTo != null) return null;
  const map = object.contentMap && typeof object.contentMap === "object" ? Object.values(object.contentMap) : [];
  // with a language set, `content` can be a list: plain text and labelled text
  const content = [object.content, ...map].flat().find((v): v is string => typeof v === "string");
  const head = content?.match(HEAD);
  if (!content || !head) return null;
  return { summary: head[1] ?? null, html: content.slice(head[0].length) };
}

/** essayNoteOf for a stored object. */
export function essayNoteOfJson(objectJson: string | null): { summary: string | null; html: string } | null {
  try {
    const o = JSON.parse(objectJson ?? "null") as unknown;
    return o && typeof o === "object" ? essayNoteOf(o as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** What an image in the essay shows, by media id: the alt text she wrote in the editor. */
export function inlineAlts(html: string): Map<string, string> {
  const alts = new Map<string, string>();
  for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) {
    const id = tag.match(/src="[^"]*\/api\/media\/([A-Za-z0-9_-]+)"/)?.[1];
    const alt = tag.match(/alt="([^"]*)"/)?.[1];
    if (id && alt) {
      alts.set(id, alt.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&"));
    }
  }
  return alts;
}
