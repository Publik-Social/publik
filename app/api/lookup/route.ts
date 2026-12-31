import { isActor } from "@fedify/vocab";
import { authedRequest } from "@/lib/auth";
import { config } from "@/lib/config";
import { db } from "@/db/client";

/**
 * Why has someone in the feed no name or picture? GET /api/lookup?u=<address>
 * (a profile or a post address, signed in) asks their server the way the
 * feed does, signed and unsigned, and reports what came back, plus what
 * this server has stored for them.
 */
export async function GET(request: Request) {
  if (!(await authedRequest(request))) return Response.json({ error: "log in first" }, { status: 401 });
  const u = new URL(request.url).searchParams.get("u")?.trim() ?? "";
  if (!/^https?:\/\//.test(u)) return Response.json({ error: "missing address", example: "/api/lookup?u=https://hachyderm.io/users/name" });

  const { federation } = await import("@/federation");
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  const signedLoader = await ctx.getDocumentLoader({ identifier: config.handle });

  // the raw answer, so a refusal shows its status code
  const raw = async (signed: boolean) => {
    try {
      const doc = signed ? await signedLoader(u) : await ctx.documentLoader(u);
      const d = doc.document as Record<string, unknown>;
      return { ok: true, type: d?.type ?? null, id: d?.id ?? null, attributedTo: d?.attributedTo ?? null, preferredUsername: d?.preferredUsername ?? null, name: d?.name ?? null, hasIcon: d?.icon != null };
    } catch (e) {
      return { ok: false, error: String(e).slice(0, 400) };
    }
  };
  const [signed, unsigned] = await Promise.all([raw(true), raw(false)]);

  // a post: also look up its writer, as the feed does
  let writer: unknown = null;
  const attributed = signed.ok ? (signed as { attributedTo: unknown }).attributedTo : null;
  const writerUri = typeof attributed === "string" ? attributed : Array.isArray(attributed) && typeof attributed[0] === "string" ? attributed[0] : null;
  if (writerUri) {
    try {
      const actor = await ctx.lookupObject(writerUri, { documentLoader: signedLoader });
      writer = isActor(actor)
        ? { ok: true, id: actor.id?.href, preferredUsername: actor.preferredUsername?.toString() ?? null, name: actor.name?.toString() ?? null }
        : { ok: false, error: "not a profile", got: actor?.constructor?.name ?? null };
    } catch (e) {
      writer = { ok: false, error: String(e).slice(0, 400) };
    }
  }

  const stored = {
    inbox: db
      .prepare("SELECT actor_uri, actor_name, actor_handle, actor_avatar IS NOT NULL AS has_avatar FROM inbox_items WHERE object_uri = ? OR actor_uri = ? LIMIT 5")
      .all(u, u),
    card: db.prepare("SELECT handle, name, avatar IS NOT NULL AS has_avatar, fetched_at FROM actor_cards WHERE actor_uri = ?").get(writerUri ?? u) ?? null,
  };
  return Response.json({ address: u, signed, unsigned, writer, stored });
}
