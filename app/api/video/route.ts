/**
 * GET /api/video?u=<video address> — the title and channel of a YouTube,
 * Vimeo or PeerTube video named in a post, as JSON.
 * GET /api/video?u=<video address>&img=1 — its thumbnail.
 *
 * Fetched by this server so a reader's browser never talks to the video
 * site just by scrolling past (see lib/video-links.ts). Only addresses
 * that parse as one of those videos are looked up, and only at the
 * sites' own fixed endpoints (PeerTube servers are checked to be public
 * first), so this is not an open proxy.
 */
import { parseVideoUrl, type VideoLink } from "@/lib/video-links";
import { publicHttpsUrl } from "@/lib/remote-follow";

export const runtime = "nodejs";

type Info = { title: string | null; author: string | null; thumb: string | null };

const DAY = 24 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; info: Info }>();
const MAX_JSON = 256 * 1024;
const MAX_IMAGE = 3 * 1024 * 1024;

async function getJson(url: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(5000), headers: { accept: "application/json" } });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.length > MAX_JSON) return null;
    const data = JSON.parse(text);
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 300) : null);

async function lookUp(v: VideoLink): Promise<Info> {
  if (v.provider === "youtube") {
    const data = await getJson(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${v.id}`)}`,
    );
    return { title: str(data?.title), author: str(data?.author_name), thumb: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` };
  }
  if (v.provider === "vimeo") {
    const hash = new URL(v.embed).searchParams.get("h");
    const data = await getJson(
      `https://vimeo.com/api/oembed.json?width=960&url=${encodeURIComponent(`https://vimeo.com/${v.id}${hash ? `/${hash}` : ""}`)}`,
    );
    const thumb = str(data?.thumbnail_url);
    return {
      title: str(data?.title),
      author: str(data?.author_name),
      thumb: thumb && /^https:\/\/i\.vimeocdn\.com\//.test(thumb) ? thumb : null,
    };
  }
  const host = new URL(v.embed).hostname;
  const api = await publicHttpsUrl(`https://${host}/api/v1/videos/${v.id}`);
  const data = api ? await getJson(api.toString()) : null;
  const account = data?.account as Record<string, unknown> | undefined;
  const channel = data?.channel as Record<string, unknown> | undefined;
  const path = str(data?.previewPath) ?? str(data?.thumbnailPath);
  return {
    title: str(data?.name),
    author: str(channel?.displayName) ?? str(account?.displayName),
    thumb: path?.startsWith("/") ? `https://${host}${path}` : null,
  };
}

async function infoFor(v: VideoLink): Promise<Info> {
  const key = `${v.provider}:${new URL(v.embed).hostname}:${v.id}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < DAY) return hit.info;
  const info = await lookUp(v);
  if (cache.size >= 500) cache.delete(cache.keys().next().value!);
  cache.set(key, { at: Date.now(), info });
  return info;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const video = parseVideoUrl(params.get("u") ?? "");
  if (!video) return new Response("Not found", { status: 404 });
  const info = await infoFor(video);

  if (!params.has("img")) {
    return Response.json(
      { title: info.title, author: info.author, thumb: Boolean(info.thumb) },
      { headers: { "Cache-Control": "public, max-age=3600" } },
    );
  }

  if (!info.thumb) return new Response("Not found", { status: 404 });
  // a PeerTube thumbnail lives on a server someone named: check it again
  if (video.provider === "peertube" && !(await publicHttpsUrl(info.thumb))) return new Response("Not found", { status: 404 });
  let upstream: Response;
  try {
    upstream = await fetch(info.thumb, { redirect: "error", signal: AbortSignal.timeout(10_000) });
  } catch {
    return new Response("Bad gateway", { status: 502 });
  }
  const type = upstream.headers.get("content-type") ?? "";
  if (!upstream.ok || !/^image\/(jpeg|png|webp|gif|avif)/.test(type)) return new Response("Not found", { status: 404 });
  const body = await upstream.arrayBuffer();
  if (body.byteLength > MAX_IMAGE) return new Response("Not found", { status: 404 });
  return new Response(body, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400" } });
}
