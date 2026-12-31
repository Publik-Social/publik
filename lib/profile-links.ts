/** Profile field values that are links (client-safe, no db). */

/** "https://x.y/…", "x.y", "www.x.y/path" -> a link; anything else (pronouns, a sentence) -> null. */
export function fieldLink(value: string): { href: string; label: string } | null {
  const v = value.trim();
  if (/\s/.test(v)) return null;
  const withScheme = /^https?:\/\//i.test(v) ? v : /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(v) ? `https://${v}` : null;
  if (!withScheme) return null;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const label = (u.host.replace(/^www\./, "") + (u.pathname === "/" ? "" : u.pathname) + u.search).replace(/\/$/, "");
    return { href: u.href, label };
  } catch {
    return null;
  }
}

/** Words someone wrote beside the real badge: a tick typed there could pass for it. */
export const withoutTicks = (text: string) => text.replace(/[\u2611\u2705\u2713\u2714\u{1F5F8}\u{1F5F9}]\uFE0F?/gu, "").trim();

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * A field value as the HTML Mastodon expects in a PropertyValue: links with
 * rel="me", so a site that links back to her profile shows as verified.
 */
export function fieldValueHtml(value: string): string {
  const link = fieldLink(value);
  if (!link) return esc(value);
  return `<a href="${esc(link.href)}" rel="me nofollow noopener noreferrer" target="_blank" translate="no">${esc(link.label)}</a>`;
}
