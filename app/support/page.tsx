import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { ActorAvatar } from "@/components/actor-avatar";
import { SupportForm } from "@/components/support-form";
import { isAuthed } from "@/lib/auth";
import { hasSupporterEssays } from "@/lib/articles";
import { config } from "@/lib/config";
import { emailOn } from "@/lib/email/config";
import { getProfile } from "@/lib/profile";
import { essayForSupporters } from "@/lib/support/reading";
import { priceCents, supportMode, supportOpen, supportReady, supportSettings } from "@/lib/support/config";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const name = getProfile().name;
  return { title: `Support ${name}`, ...(supportOpen() ? {} : { robots: { index: false } }) };
}

/** /support: pick an amount, then pay at Mollie. With a test key only she can see it. */
export default async function SupportPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const authed = await isAuthed();
  if (!(supportOpen() || (authed && supportReady()))) notFound();
  const profile = getProfile();
  const essay = essayForSupporters((await searchParams).from);
  const { text, amounts, yearly, seller } = supportSettings();
  const first = profile.name.split(/\s+/)[0];
  return (
    <>
      <AppHeader handle={config.displayHandle} me={profile} bare back="/" folio={{ section: "Support" }} />
      <main className="mx-auto w-full max-w-[520px] px-(--gutter) pt-9 pb-24 sm:pt-14">
        {supportMode() === "test" && (
          <p className="mb-7 rounded-2xl bg-muted px-4 py-3 text-sm text-ink-2">
            <b className="font-semibold text-foreground">Test mode.</b> Only you can see this page, and no real money moves.
          </p>
        )}
        <ActorAvatar src={profile.avatarUrl} name={profile.name} handle={config.displayHandle} size={72} />
        <h1 className="mt-5 font-display text-[44px] leading-[0.98] tracking-[-0.022em] text-balance sm:text-[54px]">Support {first}.</h1>
        <p className="mt-4 font-serif text-[19px] leading-[1.45] whitespace-pre-line text-ink-2">
          {text || `Your support helps ${first} keep writing.`}
        </p>
        {hasSupporterEssays() && (
          <p className="mt-3 text-[15px] leading-[1.5] text-ink-2">
            {essay ? (
              <>
                You can read on in <span className="font-medium text-foreground">{essay.title}</span> as soon as you&rsquo;ve paid, and in every other essay.
              </>
            ) : (
              "Any amount opens every essay here."
            )}
          </p>
        )}
        <SupportForm
          options={amounts.map((n) => ({ monthly: n, month: priceCents(n, "month"), year: priceCents(n, "year") }))}
          yearly={yearly}
          from={essay?.slug ?? null}
          byEmail={emailOn()}
        />
        <p className="mt-5 text-[13px] leading-[1.55] text-muted-foreground">
          Already supporting? The link in every receipt shows your support, and lets you cancel it.
        </p>
        <div className="mt-8 border-t pt-4 text-[13px] leading-[1.55] text-muted-foreground">
          <p>
            It renews by itself until you cancel, which you can do any time from the link in every receipt. Change your mind
            within 14 days and you get your money back. The payment goes to {first}&rsquo;s own account at Mollie, a Dutch payment
            company. Your email is used for receipts and about your support{emailOn() ? ", and for new essays if you want them" : ""}, nothing else.
          </p>
          <p className="mt-3 whitespace-pre-line">
            <b className="font-semibold text-ink-2">You pay</b>
            {"\n"}
            {seller}
          </p>
        </div>
      </main>
    </>
  );
}
