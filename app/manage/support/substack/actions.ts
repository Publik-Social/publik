"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { isAuthed } from "@/lib/auth";
import { hasCommunity } from "@/lib/community";
import { emailConnected } from "@/lib/email/config";
import { setSetting } from "@/lib/settings";
import { supportOffered } from "@/lib/support/config";
import { bringOver, forgetMove, goOnRemovingFee, keyKnowsMoved, lookAround, moveState, startRemovingFee, startTelling } from "@/lib/support/moved";
import { STRIPE_KEY, StripeError, isFullKey, looksLikeStripeKey, missingPermission } from "@/lib/support/stripe";

const PAGE = "/manage/support/substack";

async function gate() {
  if (!(await isAuthed())) redirect("/login");
  if (!supportOffered() || !hasCommunity() || !emailConnected()) redirect("/manage/support");
}

/** Back to the page, fresh: its address is often the same as before. */
function back(to = ""): never {
  revalidatePath("/", "layout");
  redirect(`${PAGE}${to}`);
}

const problemOf = (error: unknown) => {
  console.error("[support] Stripe:", error);
  return error instanceof StripeError && (error.status === 401 || error.status === 403) ? "key" : "unreachable";
};

export async function connectStripeAction(formData: FormData) {
  await gate();
  const key = String(formData.get("key") ?? "").trim();
  if (isFullKey(key)) back("?error=full#stripe");
  if (!looksLikeStripeKey(key)) back("?error=key#stripe");
  let problem: string | null = null;
  try {
    problem = await missingPermission(key);
    if (!problem && !(await keyKnowsMoved(key))) problem = "other-account";
    if (!problem) {
      setSetting(STRIPE_KEY, key);
      setSetting("stripe_problem", "");
      await lookAround();
    }
  } catch (error) {
    problem = problemOf(error);
  }
  back(problem ? `?error=${problem}#stripe` : "#who");
}

export async function lookAgainAction() {
  await gate();
  let problem: string | null = null;
  try {
    await lookAround();
    if (moveState().brought) await bringOver();
  } catch (error) {
    problem = problemOf(error);
  }
  back(problem ? `?error=${problem}#stripe` : "#who");
}

export async function bringOverAction() {
  await gate();
  let problem: string | null = null;
  try {
    await bringOver();
  } catch (error) {
    problem = problemOf(error);
  }
  back(problem ? `?error=${problem}#stripe` : "#who");
}

export async function removeFeeAction() {
  await gate();
  const result = await startRemovingFee();
  if (result === "ok") after(() => goOnRemovingFee());
  back(`${result === "ok" ? "" : `?error=fee-${result}`}#leave`);
}

export async function tellAction() {
  await gate();
  startTelling();
  back("#tell");
}

/** Not behind the same gate: whoever lost the add-on can still take it back. */
export async function forgetAction() {
  if (!(await isAuthed())) redirect("/login");
  forgetMove();
  revalidatePath("/");
  redirect("/manage/support");
}
