import { mollieKey } from "@/lib/support/config";
import { syncPayment } from "@/lib/support/supporters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/support/webhook: Mollie sends `id=tr_…` when a payment changes. The rest we look up ourselves. */
export async function POST(request: Request) {
  if (!mollieKey()) return new Response("Not found", { status: 404 });
  const id = new URLSearchParams((await request.text()).slice(0, 1000)).get("id") ?? "";
  // unknown ids get the same answer as known ones
  if (!/^tr_[A-Za-z0-9]{1,60}$/.test(id)) return new Response(null, { status: 200 });
  try {
    await syncPayment(id);
  } catch (error) {
    console.error("[support] webhook", id, error);
    return new Response(null, { status: 500 }); // Mollie tries again later
  }
  return new Response(null, { status: 200 });
}
