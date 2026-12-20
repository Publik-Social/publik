import { site } from "@/lib/site";
import { handleWebhook } from "@/lib/signup/billing";

/** Mollie posts `id=tr_…` whenever a payment changes; we look it up ourselves, so the body is never trusted. */
export async function POST(req: Request) {
  if (!site.enabled) return new Response(null, { status: 404 });
  const id = new URLSearchParams(await req.text()).get("id");
  if (id) {
    try {
      console.log("mollie webhook", id, await handleWebhook(id));
    } catch (err) {
      console.error("mollie webhook", id, err);
      return new Response(null, { status: 500 }); // Mollie retries
    }
  }
  return new Response(null, { status: 200 });
}
