/**
 * Single-user session (issue #6): one password in AUTH_PASSWORD, a session
 * cookie in exchange. A stranger gets the public archive; Anna gets the
 * tool. The vault rule holds: the password lives in .env.local, never here.
 *
 * Hardened 2026-12-20. Until then the cookie was one fixed HMAC of the
 * password: every sign-in got the same value, it never changed, and
 * signing out only deleted it from that browser, so a copied cookie stayed
 * valid until the password changed. Now each sign-in gets its own random
 * token; only its SHA-256 is stored (sessions table), it expires after 30
 * days, and signing out deletes it server-side. The cookie is Secure in
 * production. Failed sign-ins are rate limited (lib/login-limit.ts).
 */
import { cookies } from "next/headers";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "@/db/client";

const COOKIE = "publik_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function password(): string {
  return process.env.AUTH_PASSWORD ?? "";
}

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function same(a: string, b: string): boolean {
  const ba = createHash("sha256").update(a).digest();
  const bb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ba, bb);
}

const now = () => new Date().toISOString();

/** A token is valid while its hash is stored and unexpired (and a password is set at all). */
function validToken(token: string | undefined): boolean {
  if (!token || !password() || !/^[0-9a-f]{64}$/.test(token)) return false;
  const row = db.prepare("SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > ?").get(digest(token), now());
  return Boolean(row);
}

export async function isAuthed(): Promise<boolean> {
  return validToken((await cookies()).get(COOKIE)?.value);
}

/** Check an incoming Request (route handlers, API surface). */
export async function authedRequest(request: Request): Promise<boolean> {
  const header = request.headers.get("cookie") ?? "";
  const match = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(header);
  return validToken(match?.[1]);
}

export async function signIn(candidate: string): Promise<boolean> {
  const pw = password();
  if (!pw || !candidate || !same(candidate, pw)) return false;
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + MAX_AGE * 1000).toISOString();
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now());
  db.prepare("INSERT INTO sessions (token_hash, expires_at) VALUES (?, ?)").run(digest(token), expires);
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // https only in production; local dev runs on http://localhost
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
  return true;
}

/** Ends this browser's session on the server too, so a copy of the cookie stops working. */
export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(digest(token));
  jar.delete(COOKIE);
}

