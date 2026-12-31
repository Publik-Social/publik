/**
 * Pausing, for a copy that someone else hosts (PUBLIK_HOSTED_BY). When its
 * owner's plan has ended, the host says so in the same answer that tells
 * about Community (lib/community.ts), and this copy closes its doors:
 * visitors and other servers get "try again later", and the owner can still
 * sign in, download everything and start again (app/paused).
 *
 * Nothing is deleted, here or on other servers. That is why they get 503:
 * "gone" would make them drop the account and its followers.
 *
 * A Publik that its owner runs is never paused.
 */
import { authedRequest } from "@/lib/auth";
import { hostedBy } from "@/lib/email/config";
import { getSetting, setSetting } from "@/lib/settings";

/** settings key; "Download everything" leaves it out */
export const PAUSED_KEY = "paused";

export const isPaused = (): boolean => Boolean(hostedBy()) && getSetting(PAUSED_KEY) === "1";
export const setPaused = (paused: boolean): void => setSetting(PAUSED_KEY, paused ? "1" : "0");

/** What goes on for everyone. Readers must be able to cancel support, get a refund and leave the emails. */
const OPEN = [
  /^\/login$/,
  /^\/api\/(health|clock)$/,
  /^\/support\/[^/]+$/,
  /^\/api\/support\//,
  /^\/email\/unsubscribe\//,
  /^\/api\/email\//,
  /^\/api\/groups\/emails\//,
  /^\/groups\/[^/]+\/membership\//,
  /^\/icon\.svg$/,
  /^\/favicon\.ico$/,
  /^\/apple-icon\.png$/,
];
/** and for the owner, signed in */
const OWNER = [/^\/paused$/, /^\/api\/export$/];

const LATER = { "Retry-After": "3600", "Cache-Control": "no-store" };

/** The answer while paused, or null to let the request through. */
export async function pausedAnswer(request: Request): Promise<Response | null> {
  if (!isPaused()) return null;
  const { pathname } = new URL(request.url);
  if (OPEN.some((p) => p.test(pathname))) return null;
  const page = /text\/html/.test(request.headers.get("accept") ?? "");
  if (await authedRequest(request)) {
    if (OWNER.some((p) => p.test(pathname))) return null;
    // also page changes inside the app, which don't ask for text/html. Next needs a
    // whole address here, and sends it on without the host
    if (request.method === "GET" && !pathname.startsWith("/api/")) return new Response(null, { status: 307, headers: { Location: new URL("/paused", request.url).href, "Cache-Control": "no-store" } });
  }
  if (!page) return Response.json({ error: "paused" }, { status: 503, headers: LATER });
  return new Response(PAGE, {
    status: 503,
    headers: { ...LATER, "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" },
  });
}

/** For visitors. It doesn't say whose page it is. */
const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Paused</title>
<style>
@font-face { font-family: Newsreader; src: url(/fonts/Newsreader-latin.woff2) format("woff2"); font-weight: 200 800; }
:root { color-scheme: light dark; }
body { margin: 0; min-height: 100dvh; display: grid; place-items: center; font: 16px/1.5 system-ui, sans-serif; text-align: center; }
main { padding: 24px; max-width: 26em; }
h1 { margin: 0 0 8px; font: 400 34px/1.15 Newsreader, Georgia, serif; letter-spacing: -.02em; }
p { margin: 0 0 8px; }
a { color: inherit; text-underline-offset: 4px; }
</style>
</head>
<body>
<main>
<h1>This Publik is paused</h1>
<p>There’s nothing to see here right now.</p>
<p>Is it yours? <a href="/login">Log in</a></p>
</main>
</body>
</html>`;
