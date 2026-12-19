import { signOut } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  await signOut();
  return Response.redirect(new URL("/", request.url), 303);
}
