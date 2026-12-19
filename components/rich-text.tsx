import Link from "next/link";
import { profileHref } from "@/lib/people-href";
import type { Mention } from "@/lib/social";

/** a web address, or an @mention (not inside an email or a URL) */
const TOKEN = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])|((?<![\w/@.])@[\w-]+(?:\.[\w-]+)*(?:@[\w-]+(?:\.[\w-]+)+)?)/g;

const linkClass = "text-highlight hover:underline";

/** "thetimes.com/business/compan…" */
function shortUrl(raw: string): string {
  let label = raw;
  try {
    const u = new URL(raw);
    label = u.hostname.replace(/^www\./, "") + (u.pathname === "/" ? "" : u.pathname) + u.search;
  } catch {}
  return label.length > 32 ? label.slice(0, 31) + "…" : label;
}

/**
 * Plain post text with its web addresses as short links and its @mentions
 * as links to the person. `mentions` (the post's Mention tags) resolve
 * short names like "@GossiTheDog"; a full "@user@domain" links even
 * without one. `internal`: link people to their page in Publik (signed
 * in); otherwise to their own server.
 */
export function RichText({ text, mentions = [], internal = true }: { text: string; mentions?: Mention[]; internal?: boolean }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    if (m[1]) {
      if (at > last) parts.push(text.slice(last, at));
      parts.push(
        <a key={at} href={m[1]} target="_blank" rel="nofollow noopener noreferrer" className={linkClass} title={m[1]}>
          {shortUrl(m[1])}
        </a>,
      );
      last = at + m[1].length;
      continue;
    }
    const token = m[2].replace(/[.-]+$/, "");
    const lower = token.toLowerCase();
    const tag =
      mentions.find((t) => t.name.toLowerCase() === lower) ?? mentions.find((t) => t.name.toLowerCase().startsWith(lower + "@"));
    const full = tag?.name ?? (token.slice(1).includes("@") ? token : null);
    if (!full) continue;
    const [user, domain] = full.slice(1).split("@");
    const href = internal ? profileHref(full, tag?.href ?? null) : (tag?.href ?? `https://${domain}/@${user}`);
    if (!href) continue;
    if (at > last) parts.push(text.slice(last, at));
    parts.push(
      internal ? (
        <Link key={at} href={href} className={linkClass} title={full}>
          {token}
        </Link>
      ) : (
        <a key={at} href={href} target="_blank" rel="nofollow noopener noreferrer" className={linkClass} title={full}>
          {token}
        </a>
      ),
    );
    last = at + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}
