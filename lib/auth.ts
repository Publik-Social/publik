/**
 * Single-user session (issue #6): one password, a session cookie in
 * exchange. A stranger gets the public archive; the owner gets the tool.
 *
 * The password is either AUTH_PASSWORD in the environment (how loverus.se is
 * set up) or, on an install set up in the browser (/setup), a scrypt hash in
 * the settings table. The environment wins when both exist.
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
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { db } from "@/db/client";
import { originFromHeaders } from "@/lib/request-origin";

const COOKIE = "publik_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days
/** marks a browser she has signed in with; it opens nothing, it only keeps
 * strangers' wrong tries from counting against her (lib/login-limit.ts) */
const DEVICE_COOKIE = "publik_device";
const DEVICE_MAX_AGE = 60 * 60 * 24 * 365;

/** settings key for the password chosen at setup: "scrypt$<salt hex>$<hash hex>" */
const HASH_KEY = "auth_password_hash";

function envPassword(): string {
  return process.env.AUTH_PASSWORD ?? "";
}

function storedHash(): string {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(HASH_KEY) as { value: string } | undefined;
  return row?.value ?? "";
}

/** Whether any password exists yet. Before setup nobody can sign in. */
export function passwordConfigured(): boolean {
  return Boolean(envPassword() || storedHash());
}

function hashPassword(plain: string): string {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${scryptSync(plain, salt, 64).toString("hex")}`;
}

/** The password check on its own, no session (the app's login exchanges it for a token). */
export function matchesPassword(candidate: string): boolean {
  if (!candidate) return false;
  const env = envPassword();
  if (env) return same(candidate, env);
  const [scheme, salt, hash] = storedHash().split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(candidate, Buffer.from(salt, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}

/**
 * Store the first password. Only succeeds once: the insert is ignored when a
 * hash already exists, so two people racing through /setup can't both win.
 */
export function claimPassword(plain: string): boolean {
  if (envPassword()) return false;
  const result = db
    .prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING")
    .run(HASH_KEY, hashPassword(plain));
  return result.changes === 1;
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
  if (!token || !passwordConfigured() || !/^[0-9a-f]{64}$/.test(token)) return false;
  const row = db.prepare("SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > ?").get(digest(token), now());
  return Boolean(row);
}

export async function isAuthed(): Promise<boolean> {
  return validToken((await cookies()).get(COOKIE)?.value);
}

/** Issue a session for a native client (app/api/app/**): the same sessions
 * table, hashes and 30-day expiry as the cookie path — but the raw token is
 * returned to the caller instead of set as a cookie. The client sends it as
 * `Authorization: Bearer <token>`; only the hash lives here. */
export function issueSessionToken(): string {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + MAX_AGE * 1000).toISOString();
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now());
  db.prepare("INSERT INTO sessions (token_hash, expires_at) VALUES (?, ?)").run(digest(token), expires);
  return token;
}

/** The bearer token of an API request, when present and well-formed. */
function bearerOf(request: Request): string | undefined {
  const header = request.headers.get("authorization") ?? "";
  return /^Bearer ([0-9a-f]{64})$/i.exec(header.trim())?.[1];
}

/**
 * Whether a browser sent this from one of this site's own pages. Hosted
 * copies are neighbours under one domain, and browsers send the cookie along
 * between neighbours, so the cookie alone doesn't say that.
 */
function fromOwnPage(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin" || site === "none";
  const origin = request.headers.get("origin");
  if (!origin) return true; // not a browser: nobody's page is behind it
  try {
    return new URL(origin).host === new URL(originFromHeaders(request.headers)).host;
  } catch {
    return false;
  }
}

/** Check an incoming Request (route handlers, API surface). Accepts the
 * browser session cookie (to change something: only from this site's own
 * pages) or a native-app bearer token. */
export async function authedRequest(request: Request): Promise<boolean> {
  const header = request.headers.get("cookie") ?? "";
  const match = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(header);
  const reading = request.method === "GET" || request.method === "HEAD";
  if ((reading || fromOwnPage(request)) && validToken(match?.[1])) return true;
  return validToken(bearerOf(request));
}

/** Ends the session behind this request's bearer token (native-app sign-out,
 * server side — a copied token stops working). */
export function signOutRequest(request: Request): void {
  const token = bearerOf(request);
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(digest(token));
}

export async function signIn(candidate: string): Promise<boolean> {
  if (!matchesPassword(candidate)) return false;
  return startSession();
}

/** This browser's stored mark, when she has signed in with it before; else null. */
export async function knownDevice(): Promise<string | null> {
  const token = (await cookies()).get(DEVICE_COOKIE)?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const hash = digest(token);
  return db.prepare("SELECT 1 FROM known_devices WHERE token_hash = ? AND expires_at > ?").get(hash, now()) ? hash : null;
}

async function rememberDevice(): Promise<void> {
  if (await knownDevice()) return;
  const token = randomBytes(32).toString("hex");
  db.prepare("DELETE FROM known_devices WHERE expires_at <= ?").run(now());
  db.prepare("INSERT INTO known_devices (token_hash, expires_at) VALUES (?, ?)").run(
    digest(token),
    new Date(Date.now() + DEVICE_MAX_AGE * 1000).toISOString(),
  );
  (await cookies()).set(DEVICE_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DEVICE_MAX_AGE,
  });
}

/** Issue a fresh session cookie (after sign-in, or right after setup). */
export async function startSession(): Promise<boolean> {
  const token = issueSessionToken();
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // https only in production; local dev runs on http://localhost
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
  await rememberDevice();
  return true;
}

/** Whether the password is fixed in the environment, so it can't be changed in the app. */
export function passwordFromEnv(): boolean {
  return Boolean(envPassword());
}

export type PasswordChange = "env" | "wrong" | "short" | "mismatch" | null;

/**
 * Settings > Password. Checks the current password, stores the new one and
 * signs out every other device: all sessions go, and this browser gets a
 * fresh one.
 */
export async function changePassword(current: string, next: string, confirm: string, min: number): Promise<PasswordChange> {
  if (envPassword()) return "env";
  if (!matchesPassword(current)) return "wrong";
  if (next.length < min) return "short";
  if (next !== confirm) return "mismatch";
  db.prepare("UPDATE settings SET value = ? WHERE key = ?").run(hashPassword(next), HASH_KEY);
  db.prepare("DELETE FROM sessions").run();
  db.prepare("DELETE FROM known_devices").run();
  await startSession();
  return null;
}

/** Ends this browser's session on the server too, so a copy of the cookie stops working. */
export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(digest(token));
  jar.delete(COOKIE);
}


/** Where to go after signing in: only a path on this site ("/people/…"), never another site. */
export function safeNext(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\") || raw.length > 1000) return null;
  if (/[\u0000-\u001f]/.test(raw)) return null;
  return raw;
}
