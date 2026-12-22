import { issueSessionToken, matchesPassword } from "@/lib/auth";
import { clearFailedLogins, clientIp, loginBlocked, recordFailedLogin } from "@/lib/login-limit";
import { appProfile } from "@/lib/app-json";

export const runtime = "nodejs";

/**
 * POST /api/app/login — native-app sign-in: password in, bearer token out.
 * Same password, same login rate limiting, same sessions table as the web's
 * cookie sign-in (30 days); the token only ever exists in hash form here.
 */
export async function POST(request: Request) {
  const ip = clientIp(request.headers);
  // blocked addresses are not even checked, so a right guess during the wait proves nothing
  if (loginBlocked(ip)) return Response.json({ error: "wait" }, { status: 429 });
  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  const password = typeof body?.password === "string" ? body.password : "";
  if (!matchesPassword(password)) {
    recordFailedLogin(ip);
    return Response.json({ error: "wrong password" }, { status: 401 });
  }
  clearFailedLogins(ip);
  return Response.json({ token: issueSessionToken(), profile: appProfile() });
}
