/**
 * RSS 2.0 for her articles: /feed.xml. Feed readers and newsletter tools
 * get the full article (content:encoded) with absolute image addresses.
 * Only public articles; while her profile is private the feed is empty.
 */
import { absoluteArticleHtml, listPublicArticles, textFromHtml } from "@/lib/articles";
import { config } from "@/lib/config";
import { isPrivate } from "@/lib/privacy";
import { getProfile } from "@/lib/profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function xml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // characters XML 1.0 forbids would break the whole feed
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");
}

/** HTML inside CDATA; "]]>" in the text would end the section early. */
function cdata(html: string): string {
  return `<![CDATA[${html.replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
}

export async function GET() {
  const origin = config.origin.replace(/\/$/, "");
  const profile = getProfile();
  const articles = isPrivate() ? [] : listPublicArticles(20);
  const self = `${origin}/feed.xml`;

  const items = articles.map((a) => {
    const link = `${origin}/a/${a.slug}`;
    const cover = a.cover_media_id ? `<p><img src="${origin}/api/media/${a.cover_media_id}" alt="" /></p>` : "";
    const subtitle = a.subtitle ? `<p><em>${xml(a.subtitle)}</em></p>` : "";
    const description = a.subtitle ?? textFromHtml(a.content_html).slice(0, 300);
    return `    <item>
      <title>${xml(a.title)}</title>
      <link>${xml(link)}</link>
      <guid isPermaLink="true">${xml(link)}</guid>
      <dc:creator>${xml(profile.name)}</dc:creator>
      <pubDate>${new Date(a.published_at!).toUTCString()}</pubDate>
      <description>${xml(description)}</description>
      <content:encoded>${cdata(cover + subtitle + absoluteArticleHtml(a.content_html, origin))}</content:encoded>
    </item>`;
  });

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(profile.name)}</title>
    <link>${xml(`${origin}/`)}</link>
    <description>${xml(profile.bio || `Articles by ${profile.name}`)}</description>
    <atom:link href="${xml(self)}" rel="self" type="application/rss+xml" />
    <language>en</language>
${articles[0]?.published_at ? `    <lastBuildDate>${new Date(articles[0].edited_at ?? articles[0].published_at).toUTCString()}</lastBuildDate>\n` : ""}${
    profile.avatarUrl
      ? `    <image><url>${xml(origin + profile.avatarUrl)}</url><title>${xml(profile.name)}</title><link>${xml(`${origin}/`)}</link></image>\n`
      : ""
  }${items.join("\n")}
  </channel>
</rss>
`;
  return new Response(body, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
