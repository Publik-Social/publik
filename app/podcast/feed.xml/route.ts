import { createHash } from "node:crypto";
import { podcastFeed } from "@/lib/podcast-feed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The podcast feed. Apps ask often, so an unchanged feed is answered with 304. */
async function serve(request: Request) {
  const feed = podcastFeed();
  if (!feed) return new Response("There is no podcast here.", { status: 404 });
  const etag = `"${createHash("sha256").update(feed.body).digest("base64url").slice(0, 27)}"`;
  const headers = { ETag: etag, "Cache-Control": "public, max-age=300" };
  // proxies that compress mark the tag as weak: W/"…"
  if (request.headers.get("if-none-match")?.includes(etag)) return new Response(null, { status: 304, headers });
  const bytes = Buffer.from(feed.body);
  return new Response(request.method === "HEAD" ? null : bytes, {
    headers: { ...headers, "Content-Type": "application/rss+xml; charset=utf-8", "Content-Length": String(bytes.length) },
  });
}

export const GET = serve;
export const HEAD = serve;
