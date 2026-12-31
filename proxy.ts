import { fedifyWith } from "@fedify/next";
import federation from "@/federation";
import { NextResponse } from "next/server";
import { PAGE_CARD_PATH } from "./lib/page-card-path";
import { foundHeaders } from "./lib/found";
import { pausedAnswer } from "./lib/paused";
import { replaceHost } from "./lib/utils";

const handle = fedifyWith(federation)();

// WebFinger must answer whatever the Accept header says (RFC 7033), but
// fedifyWith() only takes requests that ask for a federation type. A lookup
// sent with plain application/json, or no Accept at all, got the HTML 404
// page, so some apps couldn't find the person to follow. Ask for JRD on
// their behalf.
const JRD = /application\/(jrd|activity|ld)\+json|application\/xrd\+xml/;

/** Mastodon's limit too; a real activity is a few kilobytes. */
const INBOX_MAX_BYTES = 1024 * 1024;

const FEDERATED = /application\/((jrd|activity|ld)\+json|xrd\+xml)/;
const FEDERATED_PATH = /^\/(\.well-known|nodeinfo)\//;

/** Requests for Fedify, as the matcher below picks them; the rest is only looked at for pausing. */
const federated = (request: Request) =>
  FEDERATED.test(request.headers.get("accept") ?? "") ||
  FEDERATED.test(request.headers.get("content-type") ?? "") ||
  FEDERATED_PATH.test(new URL(request.url).pathname);

export default async function proxy(request: Request) {
  return (await pausedAnswer(request)) ?? (federated(request) ? federate(request) : NextResponse.next({ headers: foundHeaders(new URL(request.url).pathname) }));
}

const federate = replaceHost((request: Request) => {
  if (request.method === "POST" && Number(request.headers.get("content-length") ?? 0) > INBOX_MAX_BYTES && /\/inbox\/?$/.test(new URL(request.url).pathname)) {
    return new NextResponse("Too large", { status: 413 });
  }
  // another Publik asks for this one with the Accept header of a federation
  // request, but it's a route of the app (app/api/page)
  if (new URL(request.url).pathname === PAGE_CARD_PATH) return NextResponse.next();
  // and a member's Publik reads a group's conversations the same way (app/groups/[id]/conversations)
  if (/^\/groups\/[^/]+\/conversations$/.test(new URL(request.url).pathname)) return NextResponse.next();
  if (new URL(request.url).pathname === "/.well-known/webfinger" && !JRD.test(request.headers.get("accept") ?? "")) {
    const headers = new Headers(request.headers);
    headers.set("accept", "application/jrd+json");
    return handle(new Request(request, { headers }));
  }
  return handle(request);
});

// The first entry is for pausing (lib/paused.ts) and for what search engines
// and AI companies are asked (lib/found.ts): every page and route, except
// built files and the uploads, whose bodies Next would cut at 10 MB on their
// way through a proxy. Those need a signed-in owner anyway.
//
// The others are requests that may be federation requests: requests whose "Accept" or "Content-Type" header
// has a federation media type, NodeInfo requests, and FEP-ef61 gateway
// requests such as hashlink media, which clients fetch with, e.g.,
// "Accept: image/*".  fedifyWith() then decides which of them Fedify
// handles.
// More details: https://nextjs.org/docs/app/api-reference/file-conventions/proxy#matcher.
export const config = {
  matcher: [
    { source: "/((?!_next/|fonts/|api/media$|api/media/[^/]+/original$|api/audio|api/imports?$).*)" },
    {
      source: "/:path*",
      has: [
        {
          type: "header",
          key: "Accept",
          value: ".*application\\/((jrd|activity|ld)\\+json|xrd\\+xml).*",
        },
      ],
    },
    {
      source: "/:path*",
      has: [
        {
          type: "header",
          key: "content-type",
          value: ".*application\\/((jrd|activity|ld)\\+json|xrd\\+xml).*",
        },
      ],
    },
    { source: "/.well-known/webfinger" },
    { source: "/.well-known/nodeinfo" },
    { source: "/.well-known/x-nodeinfo2" },
    { source: "/.well-known/apgateway/:path*" },
    { source: "/nodeinfo/:path*" },
  ],
};
