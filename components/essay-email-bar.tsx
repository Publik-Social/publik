import Link from "next/link";
import { essayEmailAction } from "@/app/actions";
import { LocalTime } from "@/components/local-time";
import { frame } from "@/components/page-frame";
import { buttonVariants } from "@/components/ui/button";
import type { Mailing } from "@/lib/email/mailings";

/** On her own essay while its email hasn't left, or if it couldn't: the moment to stop it. */
export function EssayEmailBar({ mailing, readers }: { mailing: Mailing; readers: number }) {
  if (mailing.state === "sent" || mailing.state === "cancelled") return null;
  const waiting = mailing.state === "waiting";
  return (
    <div className={`${frame} pt-4`}>
      <div role="status" className="flex items-center justify-between gap-4 rounded-2xl border bg-card px-4 py-3">
        <p className="text-sm">
          {waiting ? (
            <>
              Goes to {readers.toLocaleString("en-GB")} {readers === 1 ? "reader" : "readers"} by email at <LocalTime iso={mailing.send_at} />.
            </>
          ) : mailing.state === "sending" ? (
            "The email is going out."
          ) : (
            "The email didn’t go out."
          )}
        </p>
        {waiting ? (
          <form action={essayEmailAction} className="shrink-0">
            <input type="hidden" name="post" value={mailing.post_id} />
            <button type="submit" name="do" value="stop" className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Don&rsquo;t send
            </button>
          </form>
        ) : (
          <Link href="/settings/email" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            See why
          </Link>
        )}
      </div>
    </div>
  );
}
