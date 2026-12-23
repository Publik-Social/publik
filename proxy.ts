import { fedifyWith } from "@fedify/next";
import federation from "@/federation";
import { NextResponse } from "next/server";
import { PAGE_CARD_PATH } from "./lib/page-card-path";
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

export default replaceHost((request: Request) => {
  if (request.method === "POST" && Number(request.headers.get("content-length") ?? 0) > INBOX_MAX_BYTES && /\/inbox\/?$/.test(new URL(request.url).pathname)) {
    return new NextResponse("Too large", { status: 413 });
  }
  // another Publik asks for this one with the Accept header of a federation
  // request, but it's a route of the app (app/api/page)
  if (new URL(request.url).pathname === PAGE_CARD_PATH) return NextResponse.next();
  if (new URL(request.url).pathname === "/.well-known/webfinger" && !JRD.test(request.headers.get("accept") ?? "")) {
    const headers = new Headers(request.headers);
    headers.set("accept", "application/jrd+json");
    return handle(new Request(request, { headers }));
  }
  return handle(request);
});

// This config makes the proxy run only for requests that may be
// federation requests: requests whose "Accept" or "Content-Type" header
// has a federation media type, NodeInfo requests, and FEP-ef61 gateway
// requests such as hashlink media, which clients fetch with, e.g.,
// "Accept: image/*".  fedifyWith() then decides which of them Fedify
// handles.
// More details: https://nextjs.org/docs/app/api-reference/file-conventions/proxy#matcher.
export const config = {
  matcher: [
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
