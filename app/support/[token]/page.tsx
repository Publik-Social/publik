import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { changeCardAction, essaysByEmailAction, readHereAction } from "@/app/support/actions";
import { AppHeader } from "@/components/app-header";
import { ReadingDoor } from "@/components/reading-door";
import { GiveMonth } from "@/components/give-month";
import { SupportEnd } from "@/components/support-end";
import { SupportWaiting } from "@/components/support-waiting";
import { buttonVariants } from "@/components/ui/button";
import { hasSupporterEssays } from "@/lib/articles";
import { config } from "@/lib/config";
import { emailOn, siteOrigin } from "@/lib/email/config";
import { getsEssays } from "@/lib/email/readers";
import { getProfile } from "@/lib/profile";
import { euros, supportOpen, supportSettings } from "@/lib/support/config";
import { day, price } from "@/lib/support/letters";
import { essayForSupporters, supports } from "@/lib/support/reading";
import { canGive, FRIENDS, monthPictures, monthsFrom } from "@/lib/support/months";
import { firstPaymentStatus, refreshPending, regretUntil, supporterByToken } from "@/lib/support/supporters";

export const dynamic = "force-dynamic";
// the address is the reader's private way in: keep it out of search and out of referrers
export const metadata: Metadata = { title: "Your support", robots: { index: false }, referrer: "no-referrer" };

/** /support/<token>: where Mollie sends them back to, and where every receipt links. */
export default async function SupporterPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ read?: string; card?: string }> }) {
  const { token } = await params;
  const { read, card } = await searchParams;
  const found = supporterByToken(token);
  if (!found) notFound();
  const s = await refreshPending(found);
  const profile = getProfile();
  const first = profile.name.split(/\s+/)[0];
  const status = firstPaymentStatus(s);
  const regret = regretUntil(s);
  const reads = hasSupporterEssays() && (s.state === "active" || s.state === "cancelled") && supports(s.email);
  const mail = emailOn() && (s.state === "active" || s.state === "cancelled") && supports(s.email) ? (getsEssays(s.email) ? "on" : "off") : null;
  // back from paying, on their way to an essay
  const essay = s.state === "active" && reads ? essayForSupporters(read) : null;

  // paid in Substack's iPhone app, or read there for free: nothing here to cancel
  const guest = s.source === "apple" || s.source === "gift";
  const seller = supportSettings().seller;
  const copy =
    guest
      ? s.state === "cancelled"
        ? { title: "Welcome.", text: `You can read every essay by ${profile.name} here until ${day(s.paid_until!)}, just as on Substack.${supportOpen() ? ` To go on after that, support ${first} here.` : ""}` }
        : { title: "Your time is up.", text: `Your subscription from Substack has ended. Thank you for reading ${first}.` }
      : s.state === "pending"
      ? status === "failed"
        ? { title: "Nothing was charged.", text: "The payment wasn’t finished. You can try again whenever you like." }
        : { title: "One moment…", text: "We’re waiting for Mollie to confirm your payment. With some banks this takes a while. You’ll get an email when it’s through, so you can close this page." }
      : s.state === "active"
        ? { title: "Thank you.", text: `${s.source === "stripe" ? "Your subscription from Substack goes on here. " : ""}You support ${first} with ${price(s)}. The next payment is on ${day(s.paid_until!)}.` }
        : s.refund_owed
          ? { title: "Your support has ended.", text: `Nothing more will be charged. ${first} will pay back ${euros(s.amount_cents)} within 14 days.` }
          : {
              title: "Your support has ended.",
              text: `Nothing more will be charged. Thank you for supporting ${first}.${reads && s.paid_until ? ` You can read every essay until ${day(s.paid_until)}.` : ""}`,
            };

  // someone who can give a friend a month gets a page with room for it; how to stop stands last on it
  const gives = canGive(s) && hasSupporterEssays();
  const last = (
    <>
      {(s.state === "active" || regret) && <SupportEnd token={s.token} canCancel={s.state === "active"} regret={regret && day(regret)} back={euros(s.amount_cents)} />}
      <Link href="/" className="mt-2 text-[14px] font-medium underline underline-offset-4">
        Go to {first}&rsquo;s page
      </Link>
      {seller && <p className="mt-3 w-full border-t pt-3 text-[12.5px] leading-[1.5] whitespace-pre-line text-muted-foreground">{seller}</p>}
    </>
  );
  return (
    <>
      <AppHeader handle={config.displayHandle} me={profile} bare folio={{ section: "Your support" }} />
      <main className={gives ? "mx-auto grid w-full max-w-[calc(1040px+2*var(--gutter))] gap-11 px-(--gutter) pt-8 pb-20 sm:gap-14 sm:pt-14" : "flex min-h-[calc(100dvh-60px)] items-center justify-center px-5 py-10"}>
        <div className={`flex w-full flex-col items-start gap-3 ${gives ? "max-w-[560px]" : "surface max-w-md p-7"}`}>
          {s.mode === "test" && <p className="rounded-lg bg-muted px-2.5 py-1 text-[12.5px] font-medium text-ink-2">Test payment</p>}
          <h1 className={`font-serif ${gives ? "text-[48px] leading-none tracking-[-0.03em] sm:text-[60px]" : "text-[34px] leading-[1.05] tracking-[-0.022em]"}`}>{copy.title}</h1>
          <p role="status" className="font-serif text-[18px] leading-[1.45] text-ink-2">
            {copy.text}
          </p>
          {essay ? (
            <ReadingDoor by="receipt" token={s.token} slug={essay.slug!} first={first} />
          ) : (
            reads && (
              <form action={readHereAction} className="mt-1">
                <input type="hidden" name="token" value={s.token} />
                <button type="submit" className={buttonVariants()}>
                  Read every essay in this browser
                </button>
              </form>
            )
          )}
          {mail && (
            <form action={essaysByEmailAction} className="text-[14.5px] leading-[1.45] text-ink-2">
              <input type="hidden" name="token" value={s.token} />
              <input type="hidden" name="on" value={mail === "on" ? "0" : "1"} />
              {mail === "on" ? "New essays come to you by email, in full." : "New essays can come to you by email, in full."}{" "}
              <button type="submit" className="font-medium text-foreground underline underline-offset-4">
                {mail === "on" ? "Stop them" : "Email them to me"}
              </button>
            </form>
          )}
          {s.source === "stripe" && s.warned_at && s.state === "active" && (
            <p className="text-[14.5px] font-medium text-destructive">The last payment didn&rsquo;t go through. Check your card below.</p>
          )}
          {s.source === "stripe" && s.state === "active" && (
            <form action={changeCardAction}>
              <input type="hidden" name="token" value={s.token} />
              <button type="submit" className={buttonVariants({ variant: "secondary" })}>
                Change card
              </button>
              {card === "failed" && (
                <p role="alert" className="mt-2 text-[13.5px] font-medium text-destructive">
                  That didn&rsquo;t work. Try again in a few minutes.
                </p>
              )}
            </form>
          )}
          {guest && supportOpen() && (
            <Link href="/support" className={buttonVariants({ variant: "secondary" })}>
              Support {first}
            </Link>
          )}
          {s.state === "pending" && status === "open" && <SupportWaiting />}
          {s.state === "pending" && status === "failed" && (
            <Link href="/support" className={buttonVariants({ className: "mt-2" })}>
              Try again
            </Link>
          )}
          {!gives && last}
        </div>
        {gives && (
          <>
            <GiveMonth token={s.token} first={first} months={monthsFrom(s.id)} pictures={monthPictures(FRIENDS)} origin={siteOrigin()} />
            <div className="flex flex-col items-start gap-3 border-t pt-6">{last}</div>
          </>
        )}
      </main>
    </>
  );
}
