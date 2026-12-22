import { signOutRequest } from "@/lib/auth";

export const runtime = "nodejs";

/** POST /api/app/logout — deletes the request's bearer session server-side, so
 * a copied token stops working (the web's signOut does the same for cookies). */
export async function POST(request: Request) {
  signOutRequest(request);
  return Response.json({ ok: true });
}
