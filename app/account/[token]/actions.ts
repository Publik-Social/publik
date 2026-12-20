"use server";

import { redirect } from "next/navigation";
import { site } from "@/lib/site";
import { byToken } from "@/lib/signup/store";
import { cancel, startPayment } from "@/lib/signup/billing";

export async function payAction(token: string) {
  const s = site.enabled ? byToken(token) : undefined;
  if (!s || !["trial", "paused", "cancelled"].includes(s.status)) redirect(`/account/${token}`);
  let url: string;
  try {
    url = await startPayment(s);
  } catch (err) {
    console.error("pay", err);
    redirect(`/account/${token}?error=pay`);
  }
  redirect(url);
}

export async function cancelAction(token: string) {
  const s = site.enabled ? byToken(token) : undefined;
  if (!s || s.status !== "active") redirect(`/account/${token}`);
  try {
    await cancel(s);
  } catch (err) {
    console.error("cancel", err);
    redirect(`/account/${token}?error=cancel`);
  }
  redirect(`/account/${token}`);
}
