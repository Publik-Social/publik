/** Small helpers for the native app's routes (app/api/app/**). */
import { authedRequest } from "@/lib/auth";

export type AppBody = Record<string, unknown>;

/** Signed in, or the 401 to send back. */
export async function appGate(request: Request): Promise<Response | null> {
  return (await authedRequest(request)) ? null : Response.json({ error: "log in first" }, { status: 401 });
}

export async function appBody(request: Request): Promise<AppBody> {
  const body: unknown = await request.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body) ? (body as AppBody) : {};
}

export function appError(error: string, status = 400): Response {
  return Response.json({ error }, { status });
}

/** An http(s) address (an actor's or a post's), or null. */
export function webUri(value: unknown): string | null {
  return typeof value === "string" && value.length < 2000 && /^https?:\/\//.test(value) ? value : null;
}

/** Answers about her own things are never cached anywhere. */
export const NO_STORE = { headers: { "Cache-Control": "no-store" } };
