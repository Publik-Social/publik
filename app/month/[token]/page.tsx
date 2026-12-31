import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { Person } from "@/components/person";
import { buttonVariants } from "@/components/ui/button";
import { config } from "@/lib/config";
import { emailOn } from "@/lib/email/config";
import { getProfile } from "@/lib/profile";
import { monthByToken, pictureOf } from "@/lib/support/months";
import { StartMonth } from "./start-month";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const month = monthByToken((await params).token);
  const title = month ? `${month.giver} gives you a month of ${getProfile().name}` : undefined;
  return { title, openGraph: { title }, robots: { index: false }, referrer: "no-referrer" };
}

/** The link a supporter sent a friend: who it's from, what it is, and how to start. */
export default async function MonthPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const month = monthByToken(token);
  if (!month) notFound();
  const profile = getProfile();
  const giver = month.giver.split(/\s+/)[0];
  const picture = pictureOf(month);
  const first = profile.name.split(/\s+/)[0];
  return (
    <>
      <AppHeader handle={config.displayHandle} me={profile} bare back="/" folio={{ section: "A month" }} />
      <main className="mx-auto grid w-full grid-cols-[minmax(0,1fr)] max-w-[calc(1040px+2*var(--gutter))] gap-[30px] px-(--gutter) pt-6 pb-24 lg:grid-cols-[470px_1fr] lg:items-center lg:gap-[72px] lg:pt-16">
        <div className={`mx-auto w-full max-w-[470px] overflow-hidden rounded-[20px] bg-card shadow-[0_1px_2px_rgb(15_29_54/0.08),0_18px_40px_rgb(15_29_54/0.1)] ${month.started_at ? "opacity-60" : ""}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {picture && <img src={`/api/media/${picture}`} alt="" className="h-[260px] w-full bg-muted object-cover sm:h-[392px]" />}
          <div className={picture ? "px-6 pt-5 pb-6 sm:px-[30px] sm:pt-6 sm:pb-7" : "flex min-h-[260px] flex-col justify-end px-6 py-6 sm:min-h-[392px] sm:px-[30px] sm:py-7"}>
            <p className={`font-serif leading-[1.05] tracking-[-0.025em] text-balance break-words ${picture ? "text-[34px] sm:text-[44px]" : "text-[48px] sm:text-[64px]"}`}>For you, from {giver}</p>
            <p className="mt-2.5 text-[15px] text-muted-foreground">A month of everything {profile.name} writes</p>
          </div>
        </div>
        <div className="min-w-0">
          <Person name={`${month.giver} gives you this`} line={`${giver} supports ${profile.name}’s writing`} />
          {month.started_at ? (
            <>
              <h1 className="mt-5 font-serif text-[40px] leading-[1.05] tracking-[-0.026em] text-balance sm:text-[54px]">This month is taken.</h1>
              <p className="mt-3.5 font-serif text-[19px] leading-[1.45] text-ink-2">Somebody has started it already. You can still read everything {first} writes for everyone.</p>
              <Link href="/" className={buttonVariants({ size: "lg", className: "mt-6" })}>
                Go to {first}&rsquo;s page
              </Link>
            </>
          ) : (
            <>
              <h1 className="mt-5 font-serif text-[40px] leading-[1.05] tracking-[-0.026em] text-balance sm:text-[54px]">Read all of {first}&rsquo;s essays for a month.</h1>
              <p className="mt-3.5 font-serif text-[19px] leading-[1.45] text-ink-2">
                There&rsquo;s nothing to pay, and it ends by itself.{emailOn() && ` You also join ${first}’s email list, and can leave it any time.`}
              </p>
              <StartMonth token={token} />
            </>
          )}
        </div>
      </main>
    </>
  );
}
