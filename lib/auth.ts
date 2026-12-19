/**
 * Single-user session (issue #6): one password in AUTH_PASSWORD, a signed
 * cookie in exchange. A stranger gets the public archive; Anna gets the
 * tool. The vault rule holds: the password lives in .env.local, never here.
 */
import { cookies } from "next/headers";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const COOKIE = "publik_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function password(): string {
  return process.env.AUTH_PASSWORD ?? "";
}

function sessionValue(): string {
  const pw = password();
  if (!pw) return "";
  return createHmac("sha256", pw).update("publik-session-v1").digest("hex");
}

function same(a: string, b: string): boolean {
  const ba = createHash("sha256").update(a).digest();
  const bb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ba, bb);
}

export async function isAuthed(): Promise<boolean> {
  const value = (await cookies()).get(COOKIE)?.value;
  const expectedValue = sessionValue();
  return Boolean(expectedValue && value && same(value, expectedValue));
}

/** Check an incoming Request (route handlers, API surface). */
export async function authedRequest(request: Request): Promise<boolean> {
  const header = request.headers.get("cookie") ?? "";
  const match = new RegExp(`${COOKIE}=([^;]+)`).exec(header);
  const expectedValue = sessionValue();
  return Boolean(expectedValue && match && same(match[1], expectedValue));
}

export async function signIn(candidate: string): Promise<boolean> {
  const pw = password();
  if (!pw || !candidate || !same(candidate, pw)) return false;
  const jar = await cookies();
  jar.set(COOKIE, sessionValue(), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
  return true;
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE);
}
