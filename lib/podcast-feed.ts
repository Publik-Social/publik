/**
 * The podcast feed: what Apple Podcasts, Spotify and every other podcast
 * app read. Public episodes only. The rules it keeps to:
 * https://podcasters.apple.com/support/823-podcast-requirements
 */
import { audioOf, enclosurePath, feedUrl, getShow, listEpisodes, origin, showGuid } from "@/lib/podcast";
import { findMedia } from "@/lib/media";

export function xml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // characters XML 1.0 forbids would break the whole feed
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");
}

/** Show notes as the small HTML podcast apps show: paragraphs and links. */
function notesHtml(notes: string): string {
  return notes
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${xml(p).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, (url) => `<a href="${url}">${url}</a>`).replace(/\n/g, "<br/>")}</p>`)
    .join("");
}

export function podcastFeed(): { body: string; modified: Date } | null {
  const show = getShow();
  if (!show) return null;
  const home = `${origin()}/podcast`;
  const cover = `${origin()}/podcast/cover/${show.coverId}.${findMedia(show.coverId)?.row.mime === "image/png" ? "png" : "jpg"}`;
  const [top, sub] = show.category.split(" > ");
  const episodes = listEpisodes({ publicOnly: true });
  const items = episodes.map((post) => {
    const e = post.episode!;
    const link = `${home}/${e.number}`;
    const notes = notesHtml(post.body ?? "") + `<p><a href="${xml(link)}">${xml(link.replace(/^https?:\/\//, ""))}</a></p>`;
    return `    <item>
      <title>${xml(post.title ?? `Episode ${e.number}`)}</title>
      <link>${xml(link)}</link>
      <guid isPermaLink="false">${xml(e.guid)}</guid>
      <pubDate>${new Date(post.published_at!).toUTCString()}</pubDate>
      <enclosure url="${xml(origin() + enclosurePath(post))}" length="${e.bytes}" type="${audioOf(post)?.mime === "audio/mp4" ? "audio/x-m4a" : "audio/mpeg"}" />
      <description>${xml(notes)}</description>
      ${e.seconds ? `<itunes:duration>${e.seconds}</itunes:duration>\n      ` : ""}<itunes:episode>${e.number}</itunes:episode>
      <itunes:episodeType>full</itunes:episodeType>
      <itunes:explicit>${show.explicit}</itunes:explicit>${e.quote_at != null ? `\n      <podcast:soundbite startTime="${e.quote_at}.0" duration="${Math.min(60, Math.max(15, (e.seconds || 60) - e.quote_at))}.0">${xml((e.quote ?? "").slice(0, 128))}</podcast:soundbite>` : ""}
      <podcast:socialInteract uri="${xml(`${origin()}/posts/${post.id}`)}" protocol="activitypub" />
    </item>`;
  });
  const newest = episodes.map((p) => p.edited_at ?? p.published_at!).sort().at(-1);
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(show.title)}</title>
    <link>${xml(home)}</link>
    <atom:link href="${xml(feedUrl())}" rel="self" type="application/rss+xml" />
    <description>${xml(show.about)}</description>
    <language>${xml(show.language)}</language>
    <itunes:author>${xml(show.author)}</itunes:author>
    <itunes:image href="${xml(cover)}" />
    <image>
      <url>${xml(cover)}</url>
      <title>${xml(show.title)}</title>
      <link>${xml(home)}</link>
    </image>
    ${sub ? `<itunes:category text="${xml(top)}"><itunes:category text="${xml(sub)}" /></itunes:category>` : `<itunes:category text="${xml(top)}" />`}
    <itunes:explicit>${show.explicit}</itunes:explicit>
    <itunes:type>episodic</itunes:type>
    <podcast:guid>${showGuid()}</podcast:guid>
    <podcast:medium>podcast</podcast:medium>
${show.email ? `    <itunes:owner><itunes:name>${xml(show.author)}</itunes:name><itunes:email>${xml(show.email)}</itunes:email></itunes:owner>\n` : ""}${newest ? `    <pubDate>${new Date(newest).toUTCString()}</pubDate>\n` : ""}${items.join("\n")}
  </channel>
</rss>
`;
  return { body, modified: newest ? new Date(newest) : new Date(0) };
}
