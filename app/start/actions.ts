"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { site } from "@/lib/site";
import { cleanAddress, cleanEmail, cleanUsername } from "@/lib/signup/names";
import { byAddress, create, newToken } from "@/lib/signup/store";
import { mails, send } from "@/lib/signup/mail";

export type StartState = {
  values: { username: string; address: string; email: string };
  errors: { username?: string; address?: string; email?: string; form?: string };
};

// a few signups an hour per address is plenty for people and dull for bots
const attempts = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const list = (attempts.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  list.push(now);
  attempts.set(ip, list);
  return list.length > 5;
}

export async function startAction(_prev: StartState, form: FormData): Promise<StartState> {
  if (!site.enabled) redirect("/");
  const raw = (k: string) => String(form.get(k) ?? "");
  if (raw("website")) redirect("/start"); // honeypot
  const u = cleanUsername(raw("username"));
  const a = cleanAddress(raw("address"), u.value);
  const e = cleanEmail(raw("email"));
  const values = { username: u.value ?? raw("username"), address: raw("address"), email: e.value ?? raw("email") };
  const taken = (v: string) => `${v}.${site.hostedDomain} is taken. Try another.`;
  const errors: StartState["errors"] = { username: u.error, address: a.error, email: e.error };
  if (!a.error && a.value && byAddress(a.value)) errors.address = taken(a.value);
  if (errors.username || errors.address || errors.email) return { values, errors };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (limited(ip)) return { values, errors: { form: "Too many signups from here. Try again in an hour." } };

  const token = newToken();
  const s = create(u.value!, a.value!, e.value!, token);
  if (!s) return { values, errors: { address: taken(a.value!) } };
  await send(mails.welcome(s, token)).catch((err) => console.error("welcome mail", err));
  await send(mails.adminNew(s)).catch((err) => console.error("admin mail", err));
  redirect(`/account/${token}?new=1`);
}
