import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { site } from "@/lib/site";
import { byToken, type Signup } from "@/lib/signup/store";
import { SiteHeader } from "@/components/site/site-chrome";
import { payAction, cancelAction } from "./actions";

export const metadata: Metadata = { title: "Your Publik", robots: { index: false }, referrer: "no-referrer" };

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Stockholm" }) : "";

const primary = "flex h-[46px] items-center rounded-full bg-primary px-[22px] text-[15px] font-medium text-primary-foreground transition hover:bg-primary/90";
const outline = "flex h-[46px] items-center rounded-full border border-foreground px-[22px] text-[15px] font-medium transition hover:bg-muted";
const note = "mb-6 border-l-2 border-highlight py-0.5 pl-3.5 text-[15px] leading-normal text-ink-2";

function Rows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="mb-5 grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-[15px]">
      {rows.map(([k, v]) => [
        <dt key={`${k}t`} className="text-muted-foreground">{k}</dt>,
        <dd key={`${k}d`}>{v}</dd>,
      ])}
    </dl>
  );
}

function Status({ s, token }: { s: Signup; token: string }) {
  const domain = `${s.address}.${site.hostedDomain}`;
  const link = <a href={`https://${domain}`} className="underline underline-offset-4">{domain}</a>;
  const pay = (label: string) => (
    <form action={payAction.bind(null, token)}><button type="submit" className={primary}>{label}</button></form>
  );
  switch (s.status) {
    case "waiting":
      return <p className={note}>We&rsquo;re setting up your Publik. You&rsquo;ll get an email with a setup link within a day. Your {site.trialDays} free days start then.</p>;
    case "trial":
      return (
        <>
          <Rows rows={[["Site", link], ["Free trial", `until ${fmt(s.trial_ends_at)}`]]} />
          {pay(`Add payment, €${site.priceLabel} a month`)}
          <p className="mt-3.5 text-[13.5px] text-muted-foreground">Your first month starts when the trial ends, not today. Pay by card, SEPA direct debit or Klarna.</p>
        </>
      );
    case "active":
      return (
        <>
          <Rows rows={[["Site", link], ["Plan", `€${site.priceLabel} a month`], ["Paid until", fmt(s.paid_until)]]} />
          <form action={cancelAction.bind(null, token)}><button type="submit" className={outline}>Cancel subscription</button></form>
          <p className="mt-3.5 text-[13.5px] text-muted-foreground">If you cancel, your Publik stays online until {fmt(s.paid_until)} and you can download everything.</p>
        </>
      );
    case "cancelled":
      return (
        <>
          <Rows rows={[["Site", link], ["Cancelled", `online until ${fmt(s.paid_until)}`]]} />
          {pay(`Start again, €${site.priceLabel} a month`)}
        </>
      );
    case "paused": {
      const until = s.paused_at ? new Date(new Date(s.paused_at).getTime() + site.pausedKeepDays * 86_400_000).toISOString() : null;
      return (
        <>
          <p className={note}>Your Publik is paused. You can still sign in and download everything until {fmt(until)}.</p>
          {pay(`Start it again, €${site.priceLabel} a month`)}
        </>
      );
    }
    default:
      return <p className={note}>This Publik has been deleted.</p>;
  }
}

export default async function AccountPage({
  params, searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ new?: string; paid?: string; error?: string }>;
}) {
  if (!site.enabled) notFound();
  const { token } = await params;
  const q = await searchParams;
  const s = byToken(token);
  if (!s) notFound();
  return (
    <div className="min-h-screen pb-20">
      <SiteHeader cta={false} />
      <main className="mx-auto max-w-[560px] px-5">
        <h1 className="mt-10 mb-3.5 font-display text-[clamp(38px,7vw,56px)] leading-[1.04] tracking-[-0.025em]">
          Your <i>Publik</i>
        </h1>
        {q.new !== undefined && (
          <p className="mb-7 font-serif text-[20px] text-ink-2">Thanks! Check your email: we&rsquo;ve sent you a link to this page. Keep it, it&rsquo;s how you manage your Publik.</p>
        )}
        {q.paid !== undefined && <p className={note}>Thank you. It can take a minute for the payment to show here.</p>}
        {q.error && (
          <p className="mb-6 rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            {q.error === "cancel" ? "We couldn’t cancel right now. Please try again, or reply to any of our emails." : "We couldn’t start the payment. Please try again in a moment."}
          </p>
        )}
        <div className="surface p-6">
          <p className="mt-1.5 mb-[18px] font-serif text-[clamp(22px,5vw,30px)] leading-[1.2] break-all">
            @{s.username}@<i className="text-highlight">{s.address}</i>.{site.hostedDomain}
          </p>
          <Status s={s} token={token} />
        </div>
      </main>
    </div>
  );
}
