import type { MetadataRoute } from "next";
import { askedToStayAway } from "@/lib/found";

// her answers can change at any time
export const dynamic = "force-dynamic";

/** Search engines may always come in, also when she keeps out of search: see lib/found.ts. */
export default function robots(): MetadataRoute.Robots {
  const away = askedToStayAway();
  return { rules: [{ userAgent: "*", allow: "/" }, ...(away.length > 0 ? [{ userAgent: away, disallow: "/" }] : [])] };
}
