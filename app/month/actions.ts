"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { clientIp } from "@/lib/login-limit";
import { askForMonth, giveMonth, startMonth, type MonthAnswer } from "@/lib/support/months";
import { supporterByToken } from "@/lib/support/supporters";

/** From the supporter's own page: a link for one friend. */
export async function giveMonthAction(token: string, name: string): Promise<"ok" | "name" | "none"> {
  const s = supporterByToken(String(token));
  const done = s ? giveMonth(s, name) : "none";
  if (done === "ok") revalidatePath(`/support/${s!.token}`);
  return done;
}

export async function askForMonthAction(token: string, email: string): Promise<MonthAnswer> {
  return askForMonth(String(token), String(email).slice(0, 300), clientIp(await headers()));
}

export async function startMonthAction(secret: string) {
  return startMonth(String(secret));
}
