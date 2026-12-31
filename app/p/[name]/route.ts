import { notFound, redirect } from "next/navigation";
import { addressOfOldName } from "@/lib/importing/imports";

/**
 * GET /p/{name}: where Substack keeps an essay. Someone who brings their
 * own domain along keeps their old links: they lead to the imported essay.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const address = addressOfOldName(name);
  if (!address) notFound();
  redirect(address);
}
