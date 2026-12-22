import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connectMollieAction, disconnectMollieAction, refundAction, stopEveryoneAction } from "@/app/support/actions";
import { SettingsShell } from "@/components/settings-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isAuthed } from "@/lib/auth";
import { COMMUNITY_PAGE, hasCommunity } from "@/lib/community";
import { emailConnected } from "@/lib/email/config";
import { getSetting } from "@/lib/settings";
import { SELLER_MAX, TEXT_MAX, euros, supportMode, supportOffered, supportReady, supportSettings } from "@/lib/support/config";
import { day, price } from "@/lib/support/letters";
import { listSupporters, type Supporter } from "@/lib/support/supporters";
import { RegisterGuide } from "./register-guide";
import { SupportSettingsForm } from "./support-form";

export const metadata = { title: "Support settings" };

const KEY_ERRORS: Record<string, string> = {
  key: "Mollie doesn’t know that key. Copy it again from Mollie; it starts with live_ or test_.",
  unverified: "Mollie hasn’t approved your account yet. Finish the steps in Mollie, then try again.",
  methods: "Turn on card payments or SEPA Direct Debit in Mollie first. Monthly payments need one of them.",
  "other-account": "That key belongs to a different Mollie account than the one your supporters pay to. Use a key from the same account.",
  unreachable: "Mollie didn’t answer. Try again in a few minutes.",
  active: "People still support you, and without the key they couldn’t cancel here. Stop all payments first.",
};

/** Settings > Support: her Mollie account, what the page says, and who supports her. */
export default async function SupportSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { saved, error } = await searchParams;
  if (!(await isAuthed())) redirect("/login");
  if (!supportOffered()) notFound();

  const community = hasCommunity();
  const current = supportMode();
  // whoever has supporters keeps this page, to see them and stop their payments
  const hasSupporters = current != null && listSupporters(current).length > 0;
  if (!community && !hasSupporters) {
    return (
      <SettingsShell current="support">
        <section aria-label="Support" className="rounded-2xl border bg-card px-5 py-5">
          <h2 className="text-sm font-medium">Let readers support you</h2>
          <p className="mt-1.5 text-sm text-ink-2">
            Readers can pay you every month, straight to your own account. It&rsquo;s part of Community, an add-on to your plan.
          </p>
          <Link href={COMMUNITY_PAGE} className={buttonVariants({ variant: "secondary", className: "mt-4" })}>
            See Community
          </Link>
        </section>
      </SettingsShell>
    );
  }

  const email = emailConnected();
  if (!email && !hasSupporters) {
    return (
      <SettingsShell current="support">
        <section aria-label="Support" className="rounded-2xl border bg-card px-5 py-5">
          <h2 className="text-sm font-medium">Let readers support you</h2>
          <p className="mt-1.5 text-sm text-ink-2">
            Readers can pay you every month, straight to your own account. Receipts go out by email, so connect email first.
          </p>
          <Link href="/settings/email" className={buttonVariants({ variant: "secondary", className: "mt-4" })}>
            Go to Email
          </Link>
        </section>
      </SettingsShell>
    );
  }

  const mode = supportMode();
  const supporters = mode ? listSupporters(mode) : [];
  const keyError = error ? KEY_ERRORS[error] : undefined;

  return (
    <SettingsShell current="support">
      {!community && (
        <p className="rounded-2xl bg-muted px-4 py-3 text-sm text-ink-2">
          You no longer have Community, so nobody new can support you. The people below still pay until they cancel or you stop
          their payments. <Link href={COMMUNITY_PAGE} className="font-medium text-foreground underline underline-offset-4">Add Community again</Link>
        </p>
      )}
      {!email && (
        <p className="rounded-2xl bg-muted px-4 py-3 text-sm text-ink-2">
          Email isn&rsquo;t connected, so nobody new can support you and receipts don&rsquo;t go out. The people below still pay.{" "}
          <Link href="/settings/email" className="font-medium text-foreground underline underline-offset-4">Go to Email</Link>
        </p>
      )}
      <section id="mollie" aria-label="Mollie" className="flex scroll-mt-24 flex-col gap-4">
        {mode ? (
          <div className="flex items-center justify-between gap-4 rounded-2xl border bg-card px-4 py-3">
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">Connected to {getSetting("mollie_name") || "Mollie"}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {mode === "test" ? "Test key: only you see the support page, and no real money moves. Paste your live key to open it." : "Readers pay straight to your Mollie account. Publik takes no share."}
              </span>
            </span>
            <form action={disconnectMollieAction}>
              <Button type="submit" variant="secondary" size="sm">
                Disconnect
              </Button>
            </form>
          </div>
        ) : (
          <div>
            <h2 className="text-sm font-medium">Let readers support you</h2>
            <p className="mt-1 text-sm text-ink-2">
              Readers pay you every month or year, straight to your own account at{" "}
              <a href="https://www.mollie.com" target="_blank" rel="noreferrer" className="underline underline-offset-4">
                Mollie
              </a>
              , a Dutch payment company. Publik takes no share. You need a registered business.
            </p>
          </div>
        )}
        {(!mode || mode === "test" || keyError) && (
          <form action={connectMollieAction} className="grid gap-2">
            <Label htmlFor="key">{mode ? "New Mollie key" : "Mollie key"}</Label>
            <div className="flex gap-2">
              <Input id="key" name="key" type="password" autoComplete="off" spellCheck={false} required placeholder="live_…" aria-invalid={Boolean(keyError) || undefined} aria-describedby="key-note" />
              <Button type="submit" size="lg" variant={mode ? "secondary" : "default"}>
                Connect
              </Button>
            </div>
            <p id="key-note" className={`text-xs ${keyError ? "font-medium text-destructive" : "text-muted-foreground"}`}>
              {keyError ?? "In Mollie, under Developers, API keys. Try everything with the test key first. The key is left out when you download everything."}
            </p>
          </form>
        )}
        {!mode && <RegisterGuide />}
      </section>

      {mode && (
        <>
          {supportReady() && (
            <Link href="/support" className={buttonVariants({ variant: "secondary", className: "w-fit" })}>
              See your support page
            </Link>
          )}
          <SupportSettingsForm settings={supportSettings()} limits={{ text: TEXT_MAX, seller: SELLER_MAX }} saved={saved === "page"} error={error} />
          <Supporters supporters={supporters} email={email} saved={saved} error={error} />
        </>
      )}
    </SettingsShell>
  );
}

function Supporters({ supporters, email, saved, error }: { supporters: Supporter[]; email: boolean; saved?: string; error?: string }) {
  const active = supporters.filter((s) => s.state === "active");
  const monthly = active.reduce((sum, s) => sum + (s.period === "year" ? s.amount_cents / 12 : s.amount_cents), 0);
  const shown = supporters.filter((s) => s.state !== "ended" || s.refund_owed);
  const ended = supporters.length - shown.length;
  return (
    <section id="supporters" aria-label="Supporters" className="scroll-mt-24 border-t pt-5">
      <h2 className="text-sm font-medium">
        {active.length} {active.length === 1 ? "supporter" : "supporters"}
      </h2>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {active.length > 0 ? `About ${euros(Math.round(monthly / 100) * 100)} a month before Mollie’s fees. ` : ""}
        Only you see this. Payments and payouts are in Mollie.
        {ended > 0 && ` ${ended} earlier ${ended === 1 ? "supporter has" : "supporters have"} left.`}
      </p>
      {saved === "stopped" && <p className="mt-3 rounded-xl bg-muted px-3 py-2.5 text-sm">All payments are stopped{email ? ", and everyone got an email." : ". No emails went out, so tell the people below yourself."}</p>}
      {saved === "refund" && <p className="mt-3 rounded-xl bg-muted px-3 py-2.5 text-sm">Done. Nothing more to pay back there.</p>}
      {error === "stop" && <p className="mt-3 rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">Some payments couldn&rsquo;t be stopped. Try again in a few minutes, or stop them in Mollie.</p>}
      {error === "refund" && <p className="mt-3 rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">Mollie didn&rsquo;t make the refund. Often the balance there is too low. Add money or pay it back yourself.</p>}
      {shown.length > 0 && (
        <ul className="mt-3 max-h-[420px] divide-y overflow-y-auto rounded-2xl border px-4">
          {shown.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <span className="min-w-0">
                <span className="block truncate text-sm">{s.email}</span>
                <span className={`block text-xs ${s.refund_owed || s.warned_at ? "text-destructive" : "text-muted-foreground"}`}>
                  {s.refund_owed
                    ? `Withdrew: pay back ${euros(s.amount_cents)} within 14 days`
                    : s.state === "cancelled"
                      ? `${price(s)} · cancelled, paid until ${day(s.paid_until!)}`
                      : s.warned_at
                        ? `${price(s)} · last payment didn’t go through`
                        : `${price(s)} · since ${day(s.started_at!)}`}
                </span>
              </span>
              {s.refund_owed === 1 && (
                <form action={refundAction} className="flex gap-2">
                  <input type="hidden" name="id" value={s.id} />
                  <Button type="submit" name="do" value="retry" size="sm" variant="secondary">
                    Pay back now
                  </Button>
                  <Button type="submit" name="do" value="done" size="sm" variant="ghost">
                    Already done
                  </Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      {active.length > 0 && (
        <details className="mt-4">
          <summary className="w-fit cursor-pointer text-[13.5px] font-medium">Stop all payments</summary>
          <form action={stopEveryoneAction} className="mt-2 flex flex-col items-start gap-3">
            <p className="text-sm text-ink-2">
              Do this before you delete your Publik or leave Mollie. Nobody is charged again, support is turned off, and{" "}
              {email ? "everyone gets an email" : "nobody gets an email, because email isn’t connected"}. It can&rsquo;t be undone: they would have to start again themselves.
            </p>
            <Button type="submit" variant="destructive">
              Stop all payments
            </Button>
          </form>
        </details>
      )}
    </section>
  );
}
