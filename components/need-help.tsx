import Link from "next/link";
import { config } from "@/lib/config";
import { hostedBy } from "@/lib/email/config";

/**
 * "Need help?" on a hosted Publik: ways to reach the people who host it.
 * Someone who runs her own sees none of this. The host answers a form at
 * /help on its own site, and messages to its @team account.
 */
export const helpForm = (host: string) => `https://${host}/help?from=${encodeURIComponent(config.origin.replace(/^https?:\/\//, ""))}`;

const link = "text-foreground underline underline-offset-4";

/** One line, for the pages she sees when she isn't signed in or can't use her Publik. */
export function NeedHelp({ className = "" }: { className?: string }) {
  const host = hostedBy();
  if (!host) return null;
  return (
    <p className={`text-[13px] text-muted-foreground ${className}`}>
      Need help? <a href={helpForm(host)} className={link}>Write to us</a>, and a person answers.
    </p>
  );
}

/** Under the list in Settings, where Messages works too. Null when nobody hosts it, so no empty space is left.
 * Kept to one line, because the column is narrow: the message and the form each say what not to send. */
export function settingsHelp() {
  const host = hostedBy();
  if (!host) return undefined;
  return (
    <div className="border-t pt-4 text-[13px] leading-relaxed text-muted-foreground">
      <p className="font-medium text-foreground">Need help?</p>
      <p>
        <Link href={`/inbox?to=${encodeURIComponent(`@team@${host}`)}`} className={link}>Message us</Link> or{" "}
        <a href={helpForm(host)} className={link}>email us</a>
      </p>
    </div>
  );
}
