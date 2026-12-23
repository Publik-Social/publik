import { signRequest } from "@fedify/fedify";
import { authedRequest } from "@/lib/auth";
import { config } from "@/lib/config";
import { mayFetch } from "@/lib/remote-follow";
import { isKnownStoryMedia } from "@/lib/remote-stories";

export const runtime = "nodejs";

/**
 * GET /api/story-media?u=<remote url> — a followed Publik person's story
 * media, fetched HTTP-signed as her (their server only serves it to a
 * follower). Signed-in only, and only for URLs that a stored, live story
 * references, so this is never an open proxy.
 */
export async function GET(request: Request) {
  if (!(await authedRequest(request))) return new Response("Not found", { status: 404 });
  const u = new URL(request.url).searchParams.get("u") ?? "";
  let target: URL;
  try {
    target = new URL(u);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  if (!/^https?:$/.test(target.protocol) || !isKnownStoryMedia(target.href) || !(await mayFetch(target.href))) {
    return new Response("Not found", { status: 404 });
  }

  const { federation } = await import("@/federation");
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  const [pair] = await ctx.getActorKeyPairs(config.handle);
  const headers = new Headers({ Accept: "image/*, video/*" });
  const range = request.headers.get("range");
  if (range) headers.set("Range", range);
  const signed = await signRequest(new Request(target, { headers }), pair.privateKey, pair.keyId);

  let upstream: Response;
  try {
    upstream = await fetch(signed, { redirect: "error", signal: AbortSignal.timeout(20_000) });
  } catch {
    return new Response("Bad gateway", { status: 502 });
  }
  if (!upstream.ok && upstream.status !== 206) return new Response("Not found", { status: 404 });
  const type = upstream.headers.get("content-type") ?? "";
  if (!/^(image|video)\//.test(type)) return new Response("Not found", { status: 404 });

  const out = new Headers({ "Content-Type": type, "Cache-Control": "private, no-store" });
  for (const h of ["content-length", "content-range", "accept-ranges"]) {
    const v = upstream.headers.get(h);
    if (v) out.set(h, v);
  }
  return new Response(upstream.body, { status: upstream.status, headers: out });
}
