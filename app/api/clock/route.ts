import { revalidatePath } from "next/cache";
import { tick } from "@/lib/clock";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/clock: only this server's own timer has the key (instrumentation.ts). */
export async function POST(request: Request) {
  const key = (globalThis as { __publikClockKey?: string }).__publikClockKey;
  if (!key || request.headers.get("authorization") !== `Bearer ${key}`) return new Response("Not found", { status: 404 });
  const { published } = await tick();
  if (published > 0) {
    revalidatePath("/");
    revalidatePath("/write");
  }
  return Response.json({ ok: true });
}
