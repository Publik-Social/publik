import { emailOn } from "@/lib/email/config";
import { countReaders } from "@/lib/email/readers";
import { leftThisMonth } from "@/lib/email/usage";

/** What the publish step needs to offer "Email it to 84 readers". */
export type EmailChoice = { readers: number; /** emails left this month; null = no limit */ left: number | null };

export function emailChoice(): EmailChoice | null {
  return emailOn() ? { readers: countReaders().confirmed, left: leftThisMonth() } : null;
}
