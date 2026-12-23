import { emailOn, replyTo } from "@/lib/email/config";
import { lastTestTo } from "@/lib/email/saved-design";
import { countReaders } from "@/lib/email/readers";
import { supportingReaders } from "@/lib/support/reading";
import { leftThisMonth } from "@/lib/email/usage";

/** What the publish step needs to offer "Email it to 84 readers". */
export type EmailChoice = { readers: number; /** emails left this month; null = no limit */ left: number | null; /** how many of them support her, and get the whole of an essay for supporters */ supporters: number; /** where a test email goes unless she types something else */ testTo: string };

export function emailChoice(): EmailChoice | null {
  return emailOn() ? { readers: countReaders().confirmed, left: leftThisMonth(), supporters: supportingReaders().length, testTo: lastTestTo() || replyTo() || "" } : null;
}
