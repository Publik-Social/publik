import { signRequest } from "@fedify/fedify";
import { authedRequest } from "@/lib/auth";
import { config } from "@/lib/config";
import { isKnownStoryMedia } from "@/lib/remote-stories";

export const runtime = "nodejs";

/** localhost / private ranges are refused unless two-instance testing is on */
function isPrivateHost(hostname: string): boolean {
  if (process.env.PUBLIK_ALLOW_PRIVATE_ADDRESS === "1") return false;
  const h = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h === "::1" ||
    /^127\./.test(h) ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    /^169\.254\./.test(h) ||
    /^(fc|fd)[0-9a-f]{2}:/.test(h) ||
    h === "0.0.0.0"
  );
}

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
  if (!/^https?:$/.test(target.protocol) || isPrivateHost(target.hostname) || !isKnownStoryMedia(target.href)) {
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
