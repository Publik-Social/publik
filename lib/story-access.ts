/**
 * May this request see a story's media? Her own signed-in session always
 * may. Another server may only while the story is live and only if the
 * request is HTTP-signed by one of her followers.
 */
import { getXForwardedRequest } from "x-forwarded-fetch";
import { authedRequest } from "@/lib/auth";
import { config } from "@/lib/config";
import { isFollower } from "@/lib/stories";

export async function signedByFollower(request: Request): Promise<boolean> {
  if (!request.headers.get("signature") && !request.headers.get("signature-input")) return false;
  try {
    const { federation } = await import("@/federation");
    // verify against the public host (tunnels/proxies), like the Fedify proxy does
    const ctx = federation.createContext(await getXForwardedRequest(request), undefined);
    const documentLoader = await ctx.getDocumentLoader({ identifier: config.handle });
    const owner = await ctx.getSignedKeyOwner({ documentLoader });
    return isFollower(owner?.id?.href);
  } catch (e) {
    console.error("[stories] signature check failed:", e);
    return false;
  }
}

export async function mayViewStoryMedia(request: Request, story: { live: boolean }): Promise<boolean> {
  if (await authedRequest(request)) return true;
  return story.live && (await signedByFollower(request));
}
