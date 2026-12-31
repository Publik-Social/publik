import { cookies } from "next/headers";
import { extendSession, memberBySession, SESSION_DAYS, sessionCookie, type SignedIn } from "@/lib/groups-by-email";

/** Who is reading a group's page, when they joined it with an email and are signed in. */
export async function signedIn(groupId: string): Promise<SignedIn | null> {
  return memberBySession(groupId, (await cookies()).get(sessionCookie(groupId))?.value);
}

/** Only for this group's own pages, half a year from now. */
export async function keepSignedIn(groupId: string, token: string): Promise<void> {
  (await cookies()).set(sessionCookie(groupId), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: `/groups/${groupId}`,
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function staySignedIn(groupId: string): Promise<void> {
  const token = (await cookies()).get(sessionCookie(groupId))?.value;
  if (!token) return;
  extendSession(token);
  await keepSignedIn(groupId, token);
}
